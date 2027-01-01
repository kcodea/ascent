import type { DuosRunState } from './duosPass';
import type { RunCosmeticSnapshot } from '@game/progression';
import type { AncientId, AncientsState } from './ancients';
import type { RankMedal } from './rank';
import type { RankAtStart } from './rankAtStart';
import type { HeroReroll } from './heroReroll';
import type { HelpfulRefreshState } from './helpfulRefresh';
import { SEASON1_FORK_PREFIX, makeRng } from '@game/core';
import type { DisplayTally } from './displayTally';
import type { CoreState, BoardMinion, BounceKind, CombatConfig, CombatOutcome, CombatResult, CombatSideState, EffectDef, Keyword, MinionQuestDef, MinionQuestReward, QuestObjectiveEvent, Rng, RubyRider, Tribe } from '@game/core';
import { ARCHIVED_RUNES, CARD_INDEX, EPIC_RUNES, LEGACY_CARD_IDS, RUNES, SETS, duosPoolFor, poolFor, type SetId } from '@game/content';
import { CONFIG, HENCHMEN_ARCHIVED, activeRift, riftBonusArmor, type RiftId } from './config';
import { DEFAULT_HERO_ID, SUMMIT_LOCK_GOLD, getHero, powerDiscoverPool, type PowerLatch } from './heroes';
import { generateQuestOffer, questOfferPlan } from './quests';
import { openStoryOffer, type StoryState } from './story';
import { newCore, type NexusState } from './nexusCore';
import { queueDiscover } from './recruit';
import { rollCiaEnchants, rollShop, stockPool } from './shop';
import { rollShardOffer } from './nexusOffer';
import { selectThreat, type ThreatId } from './threats';
import type { BoardSnapshot } from './snapshot';

// The seed / tribe derivations live in `./runTribes` (dependency-light, so the Versus server bundle can deal hero
// offers without the run state, R-VERSUS-UNIQUE-HEROES-01). Re-exported here, unchanged.
export { TAG, PLAYABLE_TRIBES, TRIBES_PER_RUN, selectRunTribes, mixSeed, liveSetFor, runTribesForSeed } from './runTribes';
import { TAG, PLAYABLE_TRIBES, selectRunTribes, mixSeed, liveSetFor, runTribesForSeed } from './runTribes';

/** The four run-wide tribe-aura channels the Aura Wash FX can announce (see `RunState.auraFx`).
 *  `demon` = the Imp aura; `mech` = the Magnetic/Attachment aura. */
export type AuraFxTribe = 'beast' | 'demon' | 'mech' | 'undead';

export interface ShopCard {
  uid: string;
  cardId: string;
  /** Rune of the Bargain Bin: this offer sells for 0 once bought (stamped onto the bought minion's `sellOverride`). */
  sellZero?: boolean;
  /** ANCIENTS × Frantic Frank: this offer was stamped by Clearance (its 2 Gold mark). Set only on a run with Ancients
   *  on; bought, it becomes a `clearanceBuy` minion (Fortune's 2 Gold sale, Bonds' stat hand-off). */
  clearance?: boolean;
  /** ANCIENT OF DEATH × Frantic Frank: this Clearance offer is on the "first one bought is free" price (cost 0). The
   *  first buy from the set re-prices the rest back to 2 Gold and clears the flag. */
  clearanceFree?: boolean;
  /** NEXUS: this Shard took a minion's place in a full Shop, so buying it brings a minion back. */
  shardFor?: true;
  /** ANCIENTS × Pete: this offer is a Contrabanana minion (the upgraded right-most offer). Set only on a run with
   *  Ancients on; read at the buy (Fortune's free Refresh). */
  banana?: boolean;
  /** Spell Cart (owner 2026-11-06): this spell offer came from a cast Cart and costs 1 less. Buying one clears the mark
   *  from the whole row, so only the first buy pays the cut. A refresh replaces the offers, and the mark with them. */
  cartCut?: boolean;
  /** ANCIENT OF FORTUNE × Darah: this HELD offer is a minion Swap sent to the Shop, and it buys back from the pairing's set
   *  price (2 Gold since owner 2026-11-19, was 0) as its base, before the rule-based discounts (`offerBuyPrice`,
   *  R-SWAP-BUY-01). Read only while that pairing is live. */
  swapFree?: boolean;
  /** ANCIENTS × Membrance: this offer was made by Memory (a "Memory minion"). Set only on a run with Ancients on; read
   *  when it is bought (Genesis' first-buy copy). */
  memory?: boolean;
  /** QUEST (`goal.ownType`, Triple Seeker; Cascades): the type this offer rolled when it showed up in the Shop
   *  (`syncMinionQuestTypes`). Printed on the Shop card and carried onto the bought minion's `minionQuestTribe`. */
  minionQuestTribe?: Tribe;
  /** Buffs applied to this offer while it's in the tavern (e.g. the hero power targeting
   *  a shop minion) — baked into the minion's stats/keywords when it's bought. */
  atk?: number;
  hp?: number;
  /** Per-SOURCE breakdown of `atk`/`hp` (Apples, Fortify, Fried Circuits, …) so the tavern inspect + the bought
   *  minion attribute the buff to the right name instead of a generic label. Sums to `atk`/`hp`. */
  buffs?: CardBuff[];
  keywords?: Keyword[];
  /** Golden Touch: this offer buys in as a Golden (offer-level flag; the buy path bakes golden:true in). */
  golden?: boolean;
  /** Pete (Contrabanana): this offer was upgraded to the tier ABOVE the Shop tier on his 3rd refresh — the UI
   *  flashes it once as the row lands so the smuggled unit reads as special. Presentation only. */
  contraband?: boolean;
  /** Croupier Ayse (Lucky Seat): this offer wears the Enchanted treatment — a purple chained wisp swirling
   *  around the card. Purely cosmetic on the card itself (it changes NOTHING about what you buy); its only
   *  mechanical role is that buying it advances `ciaEnchantedBought` toward her prize. */
  enchanted?: boolean;
  /** Moe: a set discount price for this offer (a guaranteed Attachment costs 2 Gold). When present, the buy
   *  path charges this instead of the flat minion cost, and the UI shows a green price coin (a changed price).
   *  THE STARFORM reuses this field as its LIVE PRICE (owner rules 2026-09-13): 6 at creation, −1 per refresh
   *  (floor 0), carried across turns, reset to 6 on a fresh token — see `starform.ts`. */
  cost?: number;
  /** Rune of Soul Script: the standing Undead Aura was baked onto THIS token (`starformSoulScriptBake`) — a
   *  per-token latch so rune acquisition and token creation cannot both pay it. */
  soulScriptAuraBaked?: boolean;
  /** Displacement: a board minion stashed here when swapped to the tavern — restored INTACT (all buffs /
   *  stats / progression) when re-bought or swapped back, rather than re-instantiated from base. */
  held?: BoardCard;
  /** Layaway: this offer survives rerolls (it's kept out of the pool return and re-added in place on a roll)
   *  for the CURRENT shop phase — cleared at `faceOmen`, so the first refresh after combat sweeps it (recast
   *  Layaway to keep it again). Any `cost` reduction rides the offer while it lasts. */
  kept?: boolean;
  /** THE STARFORM (set 3 Celestials, owner design 2026-09-12; rules v2 2026-09-13): this offer is the run's
   *  Starform token — a 1/1 Celestial that lives in the Shop, survives every refresh IN ITS OWN SLOT, carries a
   *  live price on `cost` (buying it = your LEFT-MOST Celestial consumes it), and grows from shop buffs + consumes. Its whole accumulated total is BAKED onto `atk`/`hp` + `buffs` (the
   *  run-wide shop channels are folded in as they happen, never read live), so `offerBuyStats` = base + atk/hp.
   *  One per run at a time. Everything that moves it lives in `starform.ts`. */
  starform?: true;
  /** Starform latch (owner rule 4): the refresh-time buffs that have ALREADY landed on this token once — Market
   *  Tormentor's right-most slot enchant (`tormentor`), Rune of the Embers' doubling (`embers`), the Display
   *  Case's left-most enchant (`displayCase`), Veinstorm's per-refresh Ruby stamp (`veinstorm`). Each lands ONE
   *  time on a Starform (the first refresh it sits in the slot) and never again on later refreshes. Play-time
   *  right-most buffs (a Shout, a hero power aimed at the row) are unaffected. See `starformRefreshLand`. */
  refreshLanded?: string[];
  /** The offer's twin of `BoardCard.spellsOnThisTurn` (player report 2026-10-23, "when in shop mirrorwing doesnt
   *  procc"): Shop spells cast on this OFFER this turn, so a Mirrorwing in the Shop keeps its "first Shop spell each
   *  turn" count per instance. Carried onto the body when it is bought (one first-spell per instance per turn,
   *  wherever it sits) and cleared at Start of Turn with the board's counters. Absent = 0. */
  spellsOnThisTurn?: number;
  /** END OF QUARTER (Set 2 rune, owner 2026-11-13): Gold off this card's price (one per copy whose 30% roll hit), and how
   *  many copies have already rolled for it, so a card rolls once per copy and never re-rolls while it stays in the Shop. */
  quarterCut?: number;
  quarterRolls?: number;
  /** The offer's twin of `BoardCard.namedSpreadUsedThisTurn` (Crash Course's "first Star Crash on this each turn"). */
  namedSpreadUsedThisTurn?: boolean;
}

/** One source's contribution to a minion's recruit-phase buffs, accumulated for the inspect panel
 *  breakdown ("Spirit Fire ×2: +6/+6"). `count` = how many times that source buffed this card. */
export interface CardBuff {
  source: string;
  attack: number;
  health: number;
  count: number;
}

export interface BoardCard {
  uid: string;
  cardId: string;
  /** DUOS-ONLY CARDS (R-DUOS-CARDS-01): a "(Once per turn)" team trigger's latch, effect id -> the turn it fired. */
  duosOnce?: Record<string, number>;
  /** DUOS-ONLY CARDS (batch A): how many times a capped team trigger fired THIS turn (effect id -> count), beside
   *  `duosOnce`'s turn stamp. "(Twice per turn)" (Bratworst Buck) caps at 2; the live text reads it ("1 left this
   *  turn"). Cleared at the turn boundary with the other per-turn latches. */
  duosUses?: Record<string, number>;
  /**
   * DEALER'S OWN LATCH — how many more Choose One cards this body will make resolve BOTH branches
   * (owner ruling 2026-08-31).
   *
   * PER INSTANCE, not a run counter, and that is the whole point: *"her card text doesn't activate until
   * she's played, so she doesn't start looking for the 'first choose one played' until she is on the
   * board. therefore, she has a fresh tracker."* Armed when she arrives AND re-armed each turn, so a Dealer
   * bought mid-turn watches from that moment instead of waiting for the next turn — and a SECOND Dealer
   * bought after the turn's first Choose One brings her own fresh latch with her.
   *
   * Spent by `spendChooseBothCharge`, which decrements EVERY armed body at once: two Dealers on board at the
   * start of a turn were both waiting for the same first card, so they are redundancy, not two cards' worth.
   */
  chooseBothLeft?: number;
  /** VERSUS DUOS (R-DUOS-PASS-01): the pass key (`<fromSeat>:<seq>`) this card last arrived through from the teammate.
   *  Identity only, never a restriction (owner 2026-10-25: "you should be able to pass cards back to your teammate"): a
   *  reload re-finds the card by it when the server says it was passed on again (the restored run gives it a fresh uid).
   *  Absent on every card that was never passed. */
  passKey?: string;
  /** CINDY × ANCIENT OF BONDS (Duos only, owner 2026-11-14, R-ANCCINDY-06): this card is one of a LINKED pair, the
   *  minion Cindy's teammate bought and the Gilded copy Golden Gratitude sent her. `id` names the link on BOTH runs
   *  (the copy's uid on the teammate's run); `a` / `h` / `g` are the stats and Gilded flag last mirrored (the baseline
   *  `duosLinkSync` measures a gain against, so a mirrored gain is never sent back). See `duosLinks.ts`. */
  duosLink?: { id: string; a: number; h: number; g?: true };
  tribe: Tribe;
  attack: number;
  health: number;
  /** Rune of the Bargain Bin: an overridden sell value (0) — read by `sellValueOf` ahead of the normal calc. */
  sellOverride?: number;
  /** ANCIENTS × Frantic Frank: bought from a Clearance-marked Shop (a "Clearance minion"). Per instance, so it survives
   *  combat, saves and hand/board moves. Fortune sells it for 2 Gold; Bonds hands its stats on when it is sold. */
  clearanceBuy?: boolean;
  /** A HAND SPELL that casts this many extra times (Rune of the Astral Draft's Discover pick). Read by `spellCasts`
   *  when the cast site passes the instance, so the x N badge previews it. Absent = 0. */
  extraCasts?: number;
  /** A HAND SPELL whose casts are MULTIPLIED by this (Ancient of Time × Hunch: a Rounded Spellbook copy "casts
   *  twice" = 2). Read by `spellCasts` beside the other "casts twice" multipliers. Absent = 1. */
  castMult?: number;
  keywords: Keyword[];
  golden: boolean;
  /** Anomaly Reactor: extra tribes granted to THIS instance beyond its printed tribe(s) (a spell-added Mech
   *  type). Honored by `isTribe` (recruit synergies / magnetize / auras) and folded into the combat minion's
   *  `tribe2` at `instantiate`. Absent = none. */
  addedTribes?: Tribe[];
  /** Anomaly Reactor's "All" mode: this instance counts as EVERY tribe for the rest of the run — `isTribe`
   *  short-circuits true, and combat seeds `universalTribe` from it. */
  allTribes?: boolean;
  /** Rune of Unity (Set 3 design pass tranche 5): set on every BOARD minion while the board NATURALLY controls every
   *  active minion type; `isTribe` then reads it as every type. Owned by `syncUnity` (recomputed, never hand-set), and
   *  never carried into combat, which re-derives Unity itself from the run flag. */
  unityTribes?: boolean;
  /** Choose One: the index into the def's `chooseOne` that the player PICKED for this instance. Purely a record
   *  of the decision — the chosen effects resolve once, at pick time — but the card must keep showing only the
   *  branch it became, so the printed text stops listing options it can no longer do (owner 2026-07-24). A
   *  golden `chooseBothWhenGolden` card gains both, so it records none and keeps its combined text. Absent on
   *  every card without a Choose One, and on one that somehow reached the board without resolving. */
  chosenOption?: number;
  /** Choose One: this instance resolved EVERY branch when it was played (a (Both) play: a charge, a rune, a
   *  golden `chooseBothWhenGolden`). Recorded so Rune of Sold Choices can repeat what it did (owner 2026-09-25);
   *  `chosenOption` stays unset on such a body, which keeps its combined text. */
  chosenBoth?: boolean;
  /** Triple-reward Discover spell: the shop tier CAPTURED when it was granted to hand, so its "peek one tier up"
   *  is frozen at grant time — taverning up afterwards no longer inflates the Discover's tier (owner 2026-07-15).
   *  Read by the `discoverOnPlay` resolution + the live card text; absent on non-granted cards. */
  grantedTier?: number;
  /** ANCIENTS × Keshi: this Triple Reward came from Keshi's Crown (its Discover may offer Tier 7 under the Ancient of
   *  Genesis). Stamped only on an Ancients run; absent everywhere else. */
  crownReward?: boolean;
  /** Per-source recruit-phase stat buffs applied to this instance (Karwind, Nadir, Spirit Fire,
   *  Fortify, …) — drives the inspect-panel breakdown. Base stats are NOT recorded here. */
  buffs?: CardBuff[];
  /** Extra magnitude on this card's summon-buff effect, accrued permanently across the run
   *  (Kennelmaster's Avenge improvements). Default/absent = 0. */
  /** Chef Gary Toast: stats handed out this shop turn (Rune of the Chef spends it as a combat Rally in the
   *  fight that follows). Per-instance — two Chefs each keep their own. Reset at the turn rollover. */
  chefGranted?: number;
  summonBonus?: number;
  /** RALLY (shop dispatch) — rallies this body has WITNESSED in the current End-of-Turn pass (Crypt Drake's
   *  "every 2 ally attacks", Rouge Rogue's Imp tally) and Evolving Abomination's per-pass doubling counter.
   *  Both are per-FIGHT counters in combat; `fireRallies` clears them around each shop pass so a shop rally
   *  can never inherit last turn's progress. */
  attackSeen?: number;
  bredCount?: number;
  /** RALLY — Sunmane Herald's accrued rally Attack on this body (what it passes on when it rallies). Genuinely
   *  per-instance and run-long, so unlike the two above it is NOT cleared between passes. */
  rallySpreadAtk?: number;
  /** Flowing Monk: flat +X/+X on top of its stepped overflow grant — created by the TRIPLE combine (the
   *  golden starts at the SUM of the two highest copies' current grants). Default/absent = 0. */
  overflowBonus?: number;
  /** Sergeant: accrued bonus on its Deathrattle HP grant, raised permanently EVERY time Sergeant gains
   *  Attack — in the shop (via addBuff) AND in combat (carried back). Seeds the combat instance + shown
   *  live on the card. Default/absent = 0. */
  hpGrantBonus?: number;
  /** Gravetwin: the Deathrattle it copied from a targeted friendly Echo minion (the onDeath EffectDefs), fired at
   *  the start of the next shop if Gravetwin survived combat. `copiedEchoName` is the source's name for display. */
  copiedEcho?: EffectDef[];
  copiedEchoName?: string;
  /** Effects GRAFTED onto this body at runtime (Sunmane Herald's spreading Rally). Combat has a per-instance
   *  `Minion.effects` list to push onto; a BoardCard has only its printed def, so grafts live here and every
   *  recruit dispatcher reads them alongside the def via `instanceEffects`. */
  grantedEffects?: EffectDef[];
  /** ASHEN HEIR (shop half, owner ruling 2026-08-26): Imp stats banked when an Imp died with no living Imp to
   *  receive them — paid out to the next Imp summoned. Mirrors the combat instance field. */
  impBank?: { attack: number; health: number };
  /** BROOD MATRON (shop half, owner ruling 2026-08-26): friend-death summons this turn, against the card's
   *  `max` cap — reset at the turn rollover, mirroring the per-fight combat counter. */
  bredThisTurn?: number;
  /** Mana-per-turn this card grants *beyond* its own def (a Money Bot magnetized into it).
   *  The card's own `manaPerTurn` is read from its def; this holds only the absorbed bonus,
   *  so it survives the magnetize-merge + triple and is lost when the card is sold. */
  manaBonus?: number;
  /** Better Bot: accrued Rally-Mech Attack welded onto this card (5 per Better Bot magnetized, golden ×2).
   *  Carried into combat where, when this attacks, your other Mechs get +this Attack. */
  rallyMechAtk?: number;
  /** Perfect Core: accrued "Rally: get a random spell" welded onto this card (1 per Perfect Core magnetized,
   *  golden ×2). Carried into combat where, when this attacks, you get this-many random spells. */
  rallySpellWeld?: number;
  /** Count of Attachments (Magnetic minions) welded onto this card, incremented each `weldMagnetic`. Drives
   *  Blueprint Cache's End-of-Turn "give your Mechs +2/+2 for every Attachment they have". */
  attachments?: number;
  /** Harry Botter: accrued spell-power aura welded onto this card (1 per Harry Botter magnetized, golden ×2).
   *  Read by `spellStatBonus` alongside the card's own `spellAura`, so a welded host keeps boosting spells. */
  spellAuraBonus?: number;
  /** Heckbinder: accrued Fodder aura welded onto this card (+1/+2 per Heckbinder magnetized, golden ×2).
   *  Read by `fodderAuraLiveBonus` alongside the card's own `fodderAura`, so a welded host keeps enriching
   *  every new Fodder while it stays on the board. */
  fodderAuraBonus?: { attack: number; health: number };
  /** Maw of the Pit: a one-combat Divine Shield earned by consuming. The 'DS' keyword is added for
   *  display + the snapshot; this flag marks it temporary so `resolveCombat` strips it after the next
   *  fight (gain it again by consuming again). */
  tempShield?: boolean;
  /** Lord of the Risen's power: a one-combat Rise. The 'R' keyword is added for display + the snapshot;
   *  this flag marks it temporary so `settleCombat` strips it after the next fight. */
  tempReborn?: boolean;
  /** Bloodlust: a one-combat mark — at the start of the next combat this minion takes an immediate out-of-turn
   *  attack, immune to retaliation for that swing ("cannot die from that attack"). Stripped post-combat. */
  bloodlust?: boolean;
  /** Bloodbinder: which stat its Rally gives Fodder — alternates `undefined`/`'atk'` ↔ `'hp'` each turn (flipped
   *  at the start of each recruit turn). Seeded into combat; the Rally reads it. */
  bloodbinderMode?: 'atk' | 'hp';
  /** Bloodlust weld: the Bloodlust spell also grants its target a one-fight Rally — on each of its own attacks,
   *  give a random friendly minion Attack equal to its own. Carried into combat + stripped post-combat, like `bloodlust`. */
  bloodlustRally?: boolean;
  /** The Reclaimer's mark: at the start of the next combat this minion is destroyed (its Deathrattle
   *  fires) and an exact copy is resummoned if there's room. Cleared each turn (re-choose). */
  resummon?: boolean;
  /** Parting Cry (spell): when this minion dies next combat, its Shout fires. Cleared at settle (one combat). */
  partingCry?: boolean;
  /** Closed Casket (spell): this minion is DESTROYED at Start of Combat next combat — a real death, so its
   *  Echo and every other death watcher fire naturally. Cleared at settle (one combat). */
  closedCasket?: boolean;
  /** Disco Dan: a hand card that cannot be PLAYED until you reach this shop tier (the T6/T4/T2 minions his
   *  Setlist Discovers on turn 1). Only THIS card is gated — the rest of the hand plays normally. The play
   *  action no-ops while `state.tier < lockedUntilTier`; the UI shows it locked. Cleared once it unlocks. */
  lockedUntilTier?: number;
  /** Brackus's Summit pick: unplayable until the run's cumulative `goldSpent` reaches this. The `play`
   *  action no-ops below it and the UI shows it locked — the same contract as `lockedUntilTier`, on a
   *  different meter. Reuses the existing run-cumulative `goldSpent` (no new counter needed). */
  lockedUntilGoldSpent?: number;
  /** Hourglass Reserve: a hand card that cannot be played until you reach this WAVE (the wave AFTER it was
   *  discovered) — the "can't play until next turn" lock. Same contract as `lockedUntilTier`, on the wave meter. */
  lockedUntilWave?: number;
  /** Guardian × Ancient of Genesis: locked in hand until you own an Epic rune. Same contract as `lockedUntilTier`; cleared at
   *  the action boundary where one is owned (`ancientSyncPass1`). */
  lockedUntilEpicRune?: true;
  /** Funeral on Loan: a BORROWED minion. Playing it triggers its Echo (Deathrattle) out of combat and destroys
   *  it (never enters the board). It is NOT discarded at turn end — it keeps in hand until played. */
  borrowed?: boolean;
  /** Ritualist: the accrued +A/+H its escalating End-of-Turn buff currently grants (grows by its `step` each
   *  trigger). Per-instance; drives `buffFodderImpsImproving`. Default/absent = 0. */
  eotBonus?: number;
  /** Spells cast while this card has been on the board — drives transform cards (Spirit Pup → Worgen
   *  at 10). Per-instance; ticks only while on the board (the spellCast trigger fires for the board). */
  spellProgress?: number;
  /** Set 3 Spirits — per-instance `onTribePlayed` tally (Festival Keeper progress, Aspect's trigger
   *  count, Forest Colossus's Spirits-since-played). Carried into combat on the body. */
  spiritTally?: number;
  /** Pummel (Han Gover, Goldvein) — the damage meter's LIFETIME run-card tally (per-instance). Seeds every
   *  combat and takes the fight's total back at settle (`playerDamageMeters`), so it carries shop → combat →
   *  shop (owner ruling 2026-09-21); the shop badge prints `total mod X`. Snapshotted with a served board, merged
   *  as the max on a triple. Only the payout is once per combat (the combat instance's `pummelFired`). */
  damageDealt?: number;
  /** The wave this card was bought on — drives Hoarder's climbing sell value (currentWave - boughtWave
   *  + 1, ×2 golden). Set in the reducer's `buy` case; absent on cards from other sources (a Hoarder that
   *  wasn't bought sells for the base 1, since it has no held-since wave). */
  boughtWave?: number;
  /** Trail Forager: extra sell value accrued (+1 Gold per Beast played while it's on the board, ×2 golden).
   *  Read by `sellValueOf`; per-instance, persists across turns for the rest of the run. Absent = 0. */
  sellBonus?: number;
  /** Runic Archivist: minions sold while this card is on the board, counted toward its every-N payout. Carries
   *  round to round (owner 2026-07-27: "progress carries round to round") and keeps the remainder past each
   *  payout, so a partial tally is never thrown away. Per-instance; absent = 0. */
  soldProgress?: number;
  /** Ex-Galloper's no-chain guard: a copy summoned "without the Echo". A BoardCard has no per-instance
   *  effects list to strip, so the shop marks the copy and the Echo dispatch skips marked bodies. */
  echoStripped?: boolean;
  /** Gold-spend meter for `goldSpent` effects (Acid, Banksly): accrues the Gold spent while this card is on
   *  the board, firing its payoff each time it crosses the threshold. Continuous across turns (carries the
   *  remainder), per-instance; absent = 0. */
  goldTick?: number;
  /** Cards-bought meter for `cardsBought` effects (Korok, Banksly): counts the cards bought while this card is
   *  on the board, firing its payoff each time it crosses the threshold. Continuous across turns (carries the
   *  remainder), per-instance; absent = 0. The buy-count sibling of `goldTick`. */
  buyTick?: number;
  /** Set 2 — cumulative cards-PLAYED tally for this instance (Mountainbond), the twin of `buyTick`. */
  playTick?: number;
  /** Golden Bell / Gilded Wings (Set 2 Epic runes, 2026-11-23): this Gilded copy gives NO Triple Reward when played
   *  (`grantGildedPlayRewards` skips it). Stamped on the granted instance only, never on the shared CardDef. */
  noTripleReward?: boolean;
  /** Set 2 — Ruby Broker: Rubies played on THIS minion this turn (its per-turn Gold cap). Reset each wave. */
  rubyRecvTick?: number;
  /** End-of-Turn tick counter for cadence effects (Frontdrake: every 3 turns, get a Dragon). Advances
   *  once per turn this card is on the board (not per Chronos repeat). Per-instance; absent = 0. */
  eotTick?: number;
  /** Set 2 — spells cast ON this minion THIS TURN (Mirrorwing Hatchling / Runefire). Reset each turn with the
   *  other per-turn counters. Incremented BEFORE a card's `spellCastOnThis` effects run, which is what stops a
   *  re-cast from re-triggering the same effect forever. Absent = 0. */
  spellsOnThisTurn?: number;
  /** Set 4 WHISPERS (owner 2026-10-13) — the TEMPORARY stat grants Whispers put on this body, one entry per
   *  source label (Tome, Runebind). Applied in the Shop, kept through that turn's combat, and stripped at the next
   *  Start of Turn (`expireWhisperBuffs`): the stats come off and so does the matching `buffs` ledger share.
   *  Engraved does not keep them (it keeps COMBAT gains only). A future card that makes a Whisper's stats permanent
   *  simply clears the entry (`keepWhisperBuffs` in `sim/whisper.ts`), leaving the stats and the ledger in place. */
  whisperBuffs?: CardBuff[];
  /** Set 4 — on a WHISPER card in hand: how many times its printed value it grants (a Gilded granter's Whisper is
   *  worth double, "Gilded = double the value and the improve"). Absent = 1. */
  whisperMult?: number;
  /** Set 4 — Tamby: its once-per-turn "get a copy of the Whisper cast on this" has fired this turn. Cleared at the
   *  turn flip with the other per-turn counters. */
  whisperCopiedThisTurn?: boolean;
  /** SEED (Gardener's Whisper, Set 3 2026-10-15): PERMANENT "Echo: summon a 3/3 Drake Pup with Taunt" stacks (a Hum
   *  kept them). No cap; each stack is its own Echo (`seedEchoEffects`). A triple SUMS the copies' stacks. */
  seedEchoes?: number;
  /** SEED: this turn's TEMPORARY stacks (kept through the turn's combat, stripped at the next Start of Turn by
   *  `expireWhisperBuffs`, like a Whisper's stats). */
  seedEchoesTemp?: number;
  /** HUM (Set 3, 2026-10-15): Whispers cast on this this turn that it has already made permanent (its cap is 1, 2
   *  Gilded). Cleared at the turn flip with the other per-turn counters (`HUM_PER_TURN`). */
  whisperKeptThisTurn?: number;
  /** RUNE OF LASTING WORDS (Set 3 Dragon Epic, owner 2026-10-21): this Dragon has already had the turn's first Whisper
   *  cast FROM HAND on it made permanent. Per Dragon, per turn: cleared at the turn flip with Hum's count. */
  lastingWordsUsedThisTurn?: boolean;
  /** The Whisper STATS this body has kept for good (a Hum keep, a Lasting Words keep), so a later reader can tell them
   *  apart from every other permanent buff: Rune of Bequeathed Secrets hands them on when this Dragon is sold
   *  (`whisperStatBonusesOf`, sim/whisper.ts). Lifetime, never cleared; a triple sums the copies'. Absent = none. */
  whisperKept?: { attack: number; health: number };
  /** WHISPER KEYWORDS (Bait's Taunt, Warding Call's Ward / Resilient Ward; Set 3 2026-10-15): the keywords a Whisper ADDED
   *  to this body (only ones it did not already have), stripped at the next Start of Turn with the stats
   *  (`expireWhisperBuffs`). A Hum keeps them (they leave this list and stay in `keywords`). */
  whisperKeywords?: Keyword[];
  /** HATCHER (Set 3, 2026-10-15): how many Start of Turns this body has seen ON THE BOARD, so its Whisper's tier is
   *  `min(6, 1 + whisperTick)`. Per instance; it does not tick in hand. A triple keeps the highest. */
  whisperTick?: number;
  /** Crash Course: its "first Star Crash on this each turn" named-spell re-cast has fired this turn (was the Adept's spread). Cleared with the other
   *  per-turn counters at Start of Turn. */
  namedSpreadUsedThisTurn?: boolean;
  /** Set 2 — RUBIES played on this minion this turn. Kept separate from `spellsOnThisTurn` on purpose: Runefire
   *  works with Rubies as well as Shop spells and reads the SUM, while Mirrorwing Hatchling is Shop-spell-only
   *  (owner 2026-07-24) and must stay blind to Rubies. One shared counter would let a Ruby silently eat
   *  Mirrorwing's once-per-turn slot without triggering it — worse than either behaviour. Absent = 0. */
  rubiesOnThisTurn?: number;
  /** Set 2 — Spellkeeper Drake: SHOP SPELLS cast this turn WHILE this minion has been on board, and the id of
   *  the first such spell. Per-instance (a Spellkeeper played mid-turn counts from its own placement, not turn
   *  start — owner 2026-07-24). Reset each turn; a fresh card starts at 0/undefined, so placement is the floor. */
  /** Next-combat spell grants on this minion (Last Stand's Rise, …) — display-only in the shop: the label
   *  prints gold-parenthesized in the card text + buff list, and the keyword badge previews. `faceOmen`
   *  stamps the REAL grant from `pendingCombatKeywords` and clears these. */
  tempGrants?: { label: string; keyword: string }[];
  boardSpellCount?: number;
  /** Voicekeeper: matching sales THIS body has witnessed this turn (per-instance, so a copy played mid-turn
   *  counts from its own placement, not from turn start). Reset each `faceOmen`. */
  soldSeen?: number;
  /** Moonhowl Mentor: taught Pups THIS body has produced this turn (per-instance — every copy owns its own
   *  "once per turn", golden = twice). Reset each `faceOmen`. */
  teachTick?: number;
  /** Gemgorge Fiend: spell+Ruby casts THIS body has witnessed since it hit the board (per-instance, so a
   *  freshly bought copy starts at 0/3 rather than inheriting the run's lifetime total). Run-long — the
   *  meter is "every 3 casts", not a per-turn window. */
  rubyCastTick?: number;
  boardFirstSpellId?: string;
  /** Set 2 — Moonhowl Mentor's Mage-Pup: the SHOP SPELL this token was taught. Its Shout casts that spell, so
   *  the token's effect is per-instance rather than baked into the CardDef. */
  taughtSpellId?: string;
  /** Set 2 — Scalechanter: Shouts triggered since its LAST improvement (a per-instance cadence counter, the
   *  Shout twin of `eotTick`). Rolls back to 0 each time it improves, so the "every 3" is a cadence rather
   *  than a running total. Absent = 0. */
  shoutTick?: number;
  /** CELESTIAL "Orbit (N)": this instance's orbit counter. An Orbit effect carrying an `every` param fires
   *  only on each Nth trigger — the same per-instance cadence shape as `shoutTick` / `buyTick`, so it
   *  carries across combat exactly as those do. */
  orbitTick?: number;
  /** Tara: accumulated stat-grants across combats (from `CombatResult.playerAscendCount`). At the card's
   *  `ascendAt` threshold it ascends to `ascendInto` in settleCombat, keeping its stats. */
  ascendProgress?: number;
  /** QUEST, THE MINION KEYWORD (`CardDef.quest`; nothing to do with `activeQuests`). This copy's progress toward its
   *  goal. It counts only while `minionQuestOwner === uid` (see there) and the Quest is not done. */
  minionQuestProgress?: number;
  /** QUEST: this copy's Quest has paid. It counts nothing more until it resets at the next Start of Turn
   *  (`startOfTurnMinionQuests`, owner 2026-12-19); a Gilded combine keeps the mark only when every copy had paid (2026-12-25). */
  minionQuestDone?: boolean;
  /** QUEST (`turns`, "survive a turn"): this minion died in the last combat, so the coming Start of Turn does not
   *  count for it. Set by the combat settle, cleared at every Start of Turn (`tickMinionQuestTurns`). */
  minionQuestDied?: true;
  /** QUEST (`goal.ownType`): the type this copy rolled when it showed up (carried from its Shop offer on a buy;
   *  rolled on reaching the hand or board otherwise). `syncMinionQuestTypes`. */
  minionQuestTribe?: Tribe;
  /** QUEST (Fable): the goal + reward this copy is on. Set in `story.ts`, again at
   *  each reset and by Tobin's hero power. Read through `minionQuestOf`. */
  minionQuestRolled?: MinionQuestDef;
  /** NEXUS'S CORE: its Pulse, Shards and Awakenings (`nexusCore.ts` owns every change). */
  core?: CoreState;
  /** FABLE'S KING: the turn this one last made its copy (`story.ts`). */
  kingWave?: number;
  /** QUEST "play minions of N different types": the types played so far. */
  minionQuestTypes?: Tribe[];
  /** QUEST: the uid of the instance this progress belongs to, stamped when the minion enters the board
   *  (`syncMinionQuests`) or is made by a triple. A COPY of the card has another uid, so it does not count on the
   *  original's progress: it starts its own Quest at 0 at the next action boundary. */
  minionQuestOwner?: string;
}

/** Put a hero's own minion on the board at the start of the run (owner 2026-12-26: not in hand). */
export function grantHeroMinion(state: RunState, id: string, extra: Partial<BoardCard> = {}): void {
  const def = CARD_INDEX[id];
  if (!def || state.board.length >= CONFIG.boardMax) return;
  state.board.push({ uid: `b${state.uidSeq++}`, cardId: def.id, tribe: def.tribe, attack: def.attack, health: def.health, keywords: [...def.keywords], golden: false, ...extra });
}

export type Phase = 'recruit' | 'combat' | 'gameover' | 'victory';

/**
 * A serializable descriptor for one pending Discover, queued behind the currently-open offer
 * (`RunState.discover`). When the open Discover resolves, the next spec is shifted off
 * `RunState.discoverQueue` and opened. Kept as plain data (not a closure) so it survives save/load:
 * the `filter` is a string id resolved back to a predicate (`discoverFilter`) when the offer opens.
 *   • `{ kind: 'spell' }`            → a 3-random-spell Discover (offerSpellDiscover).
 *   • `{ kind: 'minion'; tier; filter? }` → a minion Discover (offerDiscover) up to `tier`, weighing every
 *      eligible card EVENLY (no high-tier bias — same rule as the shop + spell Discover). Options: a fixed
 *      `exactTier` (Sprout: only that tier), a card `filter` (Help Wanted: Battlecry minions only), and
 *      `topTierFirst` — the ONE high-tier exception, set only by the golden/triple reward ("peek one tier
 *      up"), which fills from the top tier down.
 */
/**
 * How a run was started, chosen on the mode screen behind PLAY.
 *  - `ascent`   the scored climb, UNMODIFIED (no rift)
 *  - `rift`     the same climb WITH the currently active rift's rules (opt-in as of the mode picker)
 *  - `practice` the same course, any hero, unlimited Resolve, longer shop timer — unscored
 * Pinned onto the run at creation; `createRun` reads it to decide whether to adopt `activeRift()`.
 */
/** `lobby` is a seat in an 8-seat elimination lobby: it plays the ordinary game but has no course clock, because
 *  a lobby ends by elimination rather than after a fixed 17 rounds. Its Resolve is bookkeeping only — the LOBBY
 *  owns the seat's real health — so it never terminates on its own. Everything else behaves exactly like Ascent.
 *
 *  `tutorial` is a SCRIPTED lobby for the first-time-player course (Learn Ascent): same 8-seat structure, but
 *  the opponents are authored effectless `omen` boards and the shop is scripted. It is DELIBERATELY a distinct
 *  mode, not `lobby` — the run-end flow rates and uploads only when `mode === 'lobby'`, so a tutorial must not
 *  wear that mode or it would move the player's ladder rating and upload telemetry/boards. Being its own mode,
 *  it is excluded from every one of those gates for free.
 *
 *  `gauntlet` is a single-player STAGE: a 2-seat lobby against one authored, never-eliminated opponent for 10
 *  rounds with its own loss caps (`GAUNTLET_LOSS_CAPS`). Its own mode for the same reason as `tutorial` — it must
 *  never rate, upload boards or feed practice telemetry. Surviving round 10 clears the stage (`gauntletOutcome`). */
export type RunMode = 'ascent' | 'rift' | 'practice' | 'lobby' | 'tutorial' | 'gauntlet' | 'versus';

/** The `spellPowerFxUid` / `rubyPowerFxUid` value for a gain an EQUIPMENT use drove (Dual Rubetta's improving your
 *  Rubies): there is no card to play the flourish over, so the UI anchors it on the Equipment slot instead of
 *  falling back to the hand / shop row (owner report 2026-09-27). Not a real uid (it can never match a card). */
export const EQUIPMENT_FX_ANCHOR = '@equipment';
/** The same, for a gain the HERO's power drove (an Ancient). */
export const HERO_FX_ANCHOR = '@hero';
/** The same, for a gain a RUNE drove: it plays from that rune's own badge. */
export const RUNE_FX_ANCHOR = '@rune:';
export const runeFxAnchor = (runeId: string): string => RUNE_FX_ANCHOR + runeId;
/** Who is raising spell power right now: a card's uid, or one of the anchors above. Read and cleared by the reducer's
 *  before/after stamp (`spellPowerFxUid`), so it never outlives the action. Presentation only. */
export function spellPowerBy(s: RunState, by: string | undefined): void { if (by) s.spellPowerFxBy = by; }

/** A tribe the Practice "Tribes" row can pick (any real tribe; the screen offers only the tribes of the set a new
 *  run will use, `practiceTribeOptions`). */
export type PracticeTribe = Exclude<Tribe, 'neutral'>;

/** Practice-bot difficulty, 1 (gentlest) to 10. 1/3/5 are the retired Easy/Medium/Hard; 6+ add utility minions.
 *  The per-level dials live in `lobby/practiceBots.ts` (`BOT_LEVELS`). */
export type BotLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

/** The Practice "Opponent Rank" row (owner 2026-10-13): which rank's opponents a Practice game against recorded
 *  players draws. `all` = no rank (every recorded run, Practice as it always was); a medal = exactly the runs a
 *  RATED lobby of that medal draws (`practiceStrengthBand`, lobby/strengthBands.ts). */
export type PracticeRank = 'all' | 'bronze' | 'silver' | 'gold' | 'platinum';

/** The Practice setup screen's choices (owner ask 2026-08-24). Pinned onto a practice run at creation. */
export interface PracticeConfig {
  /** Who fills the other seven seats: recorded real player warbands, or effectless scaling bots. */
  opponents: 'players' | 'bots';
  /** Bot strength when `opponents === 'bots'`, 1–10 — scales the authored per-round board table and, from 6,
   *  mixes in utility minions. A saved run or persisted draft from before 2026-09-02 may still carry the old
   *  'easy' | 'medium' | 'hard' strings: always read it through `normalizeBotDifficulty`. */
  botDifficulty: BotLevel;
  /** `unlimited` = the classic Practice invulnerability + round-15 curtain; `normal` = real elimination. */
  health: 'unlimited' | 'normal';
  /** Shop-timer multiplier (1–4×), the same knob the in-run Practice timer dropdown drives; 0 = UNLIMITED (no turn
   *  clock at all, owner 2026-09-27). */
  timeMult: 0 | 1 | 2 | 3 | 4;
  /** The tribes this Practice game is played with (owner 2026-09-27): the run's active tribes become exactly these,
   *  so only their cards plus neutral cards (and their spells) appear. EMPTY = "Normal", the usual random run
   *  tribes. Read through `practiceRunTribes`, which drops any tribe the run's set does not have. A draft or run
   *  saved before 2026-09-27 may carry the retired `tribeSurge` field instead: it is ignored (reads as Normal). */
  tribes: PracticeTribe[];
  /** Which heroes the Practice hero picker offers (owner 2026-09-27): `beginner` = exactly the three starter heroes
   *  (`BEGINNER_HERO_IDS`: Indy, Warden, Keshi), shown as the usual three-choice pick; `all` = every Practice hero.
   *  Absent on drafts/runs saved before this existed: read it through `practiceHeroMode`. */
  heroes?: 'beginner' | 'all';
  /** Which rank's opponents the recorded seats are drawn from (owner 2026-10-13): `all` = every recorded run; a medal
   *  = the runs a rated lobby of that medal draws, by the same rule (R-PRACTICE-RANK-01). Absent on drafts/runs saved
   *  before this existed, and anything unknown: read it through `normalizePracticeRank` (it reads as `all`). */
  rank?: PracticeRank;
  /** GOD MODE (owner 2026-10-08): 999 Gold, no clock, the God Mode panel, and a chosen-round real board each fight.
   *  Absent / false = a normal practice run. See `godMode.ts`. */
  godMode?: boolean;
  /** DEV ONLY (owner 2026-10-26): the card SET this Practice game plays. On a DRAFT it is what the dev-only Set row
   *  picked (absent = the live set); read it through `practiceSetOf`. On a RUN it is present only when the game was
   *  created on a set other than the live one (`isPracticeDevSetRun`): its seats are generated bots on that set, and
   *  it writes no Practice row. Player builds never set it (the row is dev-only and the store strips it). */
  setId?: SetId;
}

/** The default Practice options — the classic Practice experience, so an untouched setup screen plays exactly
 *  as Practice always has (recorded opponents of every rank, invulnerable, 1× timer, Normal tribes). */
export const DEFAULT_PRACTICE_CONFIG: PracticeConfig = {
  opponents: 'players', botDifficulty: 3, health: 'unlimited', timeMult: 1, tribes: [], heroes: 'beginner', rank: 'all',
};

export type DiscoverSpec =
  | { kind: 'spell'; extraCasts?: number; duos?: DiscoverDuos } // `extraCasts` (Rune of the Astral Draft): the pick is stamped to cast that many more times
  | { kind: 'minion'; duos?: DiscoverDuos; tier: number; exactTier?: number; filter?: 'battlecry' | 'deathrattle' | 'equip' | 'quest'; tribe?: Tribe; tribes?: Tribe[]; exclude?: string; topTierFirst?: boolean; lockTier?: number; lockGold?: number; golden?: boolean; maxTier?: number; /** With `maxTier`: a tier RANGE, whatever the Shop tier (Pack Mother's "Tier 5 or 6"). */ minTier?: number; lockWave?: number; borrowed?: boolean; setStats?: { attack: number; health: number }; ancientTag?: DiscoverAncientTag }
  // A Discover from an EXPLICIT card-id pool (Rune of the Second Path's Greater-Quest reward minions; Rival's Reflection).
  // `spells` (Re-Pete x Ancient of Fortune, owner 2026-10-02: "Offer spells too"): spells in `ids` are offered too.
  // `lockWave`: the pick is locked in hand until that wave (Hourglass Reserve's `lockedUntilWave`).
  | { kind: 'pool'; ids: string[]; duos?: DiscoverDuos; borrowed?: boolean; spells?: boolean; lockWave?: number; ancientTag?: DiscoverAncientTag };
/** DUOS-ONLY CARDS (R-DUOS-CARDS-05): what a Duos Discover does besides the pick. `rest` (Disco): the options NOT taken
 *  go to the teammate as gifts. `pass` (Matchmaker): the pick itself is passed to the teammate (an effect pass).
 *  `copy` (Double Down, Duos batch 2): you keep the pick and the teammate gets a copy of it (a gift). */
export type DiscoverDuos = 'rest' | 'pass' | 'copy';
/** ANCIENTS: where a Discover came from, for the pairings that treat its pick specially (`AncientDiscoverTag`). Only set
 *  on an Ancients run. */
export type DiscoverAncientTag = 'triple' | 'crown' | 'archive' | 'discoDeath' | 'discoGenesis' | 'kindnessGenesis' | 'soulkeeper' | 'boardCopy' | 'dragonTamer' | 'guardianGenesis';

/** A quest the player has bought — its live objective progress + completion flag. Persists for the run
 *  (shown in the quest panel); one is bought per quest turn, so most heroes accumulate up to 2 (waves 5 & 11),
 *  or up to 3 with Fi's bonus Lesser-only turn-3 offer. */
export interface ActiveQuest {
  questId: string;
  progress: number;
  completed: boolean;
  /** How many times this quest has fired its reward. A one-shot quest sets `completed` and this is 1; a REPEATABLE
   *  quest (Forest Grove, Scrap Contract, Imp Census, Dark Bargain, …) never sets `completed` but bumps this on
   *  each re-fire — so telemetry/trophies can still see it was completed (and count how often). Absent = 0. */
  completionCount?: number;
  /** The Author's Hand compound objective: per-key progress toward the shared `count` (Shout / Echo / Rally each).
   *  `progress` mirrors the min of the three for the panel bar. Absent for normal single-count objectives. */
  subProgress?: { shout: number; echo: number; rally: number };
  /** A general compound objective (`event: 'compound'`): per-part progress, index-aligned with `objective.parts`.
   *  Each part has its own count; the quest completes when all parts fill. `progress` = Σ part progress (bar). */
  partProgress?: number[];
}

/** One shop-phase buff-other, captured for the UI to replay as a source→target tendril (a `minion` source, or a
 *  `deathrattle` source streaming from the slot it fell from) or sourceless (`spell` — no body to leave from).
 *  Pure display metadata: consumes no RNG and does not affect stats, so determinism / golden sims are
 *  unaffected. Mirrors the `fodderEaten` pattern. */
/** Which of the Core's powers gave a gain: its End of Turn, its Rally, its Echo, a Mirror Shard, the Mirror Core's copy, or its Giant Start of Combat. */
export type CoreGift = 'wave' | 'rally' | 'echo' | 'glass' | 'mirror' | 'giant';
export interface BuffFxEvent {
  sourceUid?: string;       // kind:'minion' → tendril from this board minion; kind:'deathrattle' → from the fallen body's last slot; absent → sourceless
  targetUid: string;
  attack: number;
  health: number;
  sourceCardId: string;     // for buffPreset (tendril tribe look)
  sourceTribe: Tribe;
  kind: 'minion' | 'spell' | 'deathrattle';
  /** Itemized per-z rewards (Blueprint Cache's "+2/+2 per Attachment") group their events into WAVES — one
   *  wave per unit of the scaler, each wave hitting EVERY eligible minion at once. The UI staggers between
   *  waves (never within one), so all the Mechs pulse together and the steps read one at a time. Absent for
   *  ordinary one-shot buffs. */
  fxWave?: number;
  /** The SPELL this source minion cast to produce the buff (Fatecarver / Mage-Pup casting Growth), when exactly
   *  one was cast by it inside the capture. A spell with its own cast effect REPLACES the source's tendril for
   *  that cast (owner ruling 2026-09-24); the UI decides, keyed on this tag. Absent for every other buff. */
  spellId?: string;
  /** The RUNE that cast `spellId` (Rune of the Gilded Ledger, Spell Market's Staff of Guel, Rune of Recurrence /
   *  Lassoing / Might), when a rune was the innermost caster. A rune has no body on the board, so its cast's buffs
   *  are `spell`-kind (sourceless); this names the rune whose node on the rune rail the presentation stems from
   *  (owner ruling 2026-09-24: "spells cast from runes and cards should use the spell effects … they can stem
   *  from the rune if there needs to be a source position"). Absent for every other buff. */
  sourceRuneId?: string;
  /** The MINION that cast `spellId`, when a minion was the innermost caster of a `spell`-kind capture (a Mage-Pup's
   *  taught Dragonflame, an Ale a minion poured). Lets a spell's per-buff row (an Ale's volley) leave the caster's
   *  body, the minion twin of `sourceRuneId` (owner 2026-09-24: "all spell animations and sfx should be wired to play
   *  whenever a spell or minion is cast/played from any source"). Absent for every other buff. */
  castByUid?: string;
  /** A RUNE gave this itself, not through a cast (Rune of Summoning's Imps, R-RUNE-IMP-GRIN-01): its effect starts at that rune's
   *  badge. Absent for every other buff. */
  fromRune?: string;
  /** A HERO POWER's grant with no body to leave from (Ancient of Bonds × Hunch): the presentation streams the generic
   *  tendril from the hero-power button instead of descending sourceless. Absent for every other buff. */
  fromHeroPower?: true;
  /** The ANCIENT whose grant this is (R-FX-ANCIENT-TENDRIL-02): set on its hero-power records and on a `trigger`-origin
   *  grant's minion-sourced record, so the presentation plays that Ancient's own tendril. Display only. */
  ancient?: AncientId;
  /** The source's SHOUT gave this, and fired this many times (Drakko): `attack` / `health` are the sum of all of them, so a
   *  presentation that shows each Shout reads the count here (R-CAPTAIN-HORN-01). Absent for every other buff. */
  shoutFires?: number;
  /** An OVERFLOW watcher gave this (R-SQUATIMUS-WRAITHS-01): the body that had no room, `n` = which one of this action (1 for the
   *  first), so what one of them set off is told apart from the next's. `own` = what the watcher gave ITSELF at the same time
   *  (`captureBuffFx` records no self-buff), `from` = the minion whose effect tried to summon it, `rune` = a RUNE gave it, not a minion
   *  (Crowded Crypt; its record names no `sourceUid`). Display only. Absent for every other buff. */
  overflow?: { n: number; cardId: string; golden?: true; own?: { attack: number; health: number }; from?: string; rune?: string };
  /** Set 4 — a HIT, not a buff: `damage` was dealt to the target by the source (a self-damaging Beast). The UI plays
   *  the owner's damage defs for it (a ribbon from the source when it hit another body, a burst on the source when it
   *  hit itself) instead of a tendril. `attack`/`health` are 0 on a hit record. Absent on every buff. */
  damage?: number;
  /** A hit that STAYS (R-FX-SHOP-STRIKE-01): Shop damage nothing in the same effect heals back (a Shop-fired Fel Spikes Echo, a Gasket
   *  Rally, a damage-all). The number says which volley of this action it belongs to, so each volley is thrown once. Always beside
   *  `damage`. Absent on a self-damaging Beast's hit, which its own +Health follows. */
  strike?: number;
  /** The Shard Weaver's Core gave it (R-FX-CORE-GIFTS-01), with which of its powers. `shard`: a bought Shard set it off, so it is shown once
   *  that Shard is in the Core. Display only. Absent for every other buff. */
  core?: { gift: CoreGift; shard?: true };
}

/** One card a Ruby landed on this action, and HOW MANY landed on it. The count is the information: a gilded
 *  Frenzied Excavator plays two per minion, and collapsing that to a uid list (which this was) made the board
 *  under-report a doubled effect as a single one. The UI renders it as a CASCADE of N-STACKS — see
 *  docs/fx-vocabulary.md. */
/**
 * One Shout a DRAKKO made go off again in the Shop (R-DRAKKO-BEAT-01): the combat log's marked `shout` for a phase with no
 * log. Presentation only: the UI gives each entry its own moment, so this repeat's numbers and arrivals wait for his beat.
 */
export interface ShoutAgainFx {
  /** The Drakko that adds this repeat. */
  sourceUid: string;
  /** The minion whose Shout goes off again, and its card. */
  targetUid: string;
  cardId: string;
  /** This repeat's own slices of `recruitBuffFx`, as [start, end): one for each effect the Shout has. */
  fx: [number, number][];
  /** This repeat's own slice of `shopStirFx`, as [start, end). Absent when it gave the Shop nothing. */
  stir?: [number, number];
  /** What this repeat alone gave the board (a repeat nested inside it keeps its own). */
  gains: { uid: string; attack: number; health: number }[];
  /** Cards that arrived on the board or in hand during it. */
  arrivals: string[];
  /** How many of this action's Shout links (`shoutLinkFx`) were already done when it began. */
  link: number;
  /** Offers it opened or queued (a Discover Shout). */
  discovers: number;
}

/**
 * One Echo a SYLUS made go off again in the Shop (R-SYLUS-ECHO-AGAIN-01): the combat log's `echoAgain` for a phase with
 * no log. Presentation only: the UI gives each entry its own moment, so this repeat's numbers and arrivals wait for it.
 */
export interface EchoAgainFx {
  /** The Sylus that adds this repeat. */
  sourceUid: string;
  /** The body whose Echo goes off again (it may already have left the board), and its card. */
  targetUid: string;
  cardId: string;
  /** This repeat's own slice of `recruitBuffFx`. */
  fxStart: number;
  fxEnd: number;
  /** This repeat's own slice of `shopStirFx`, as [start, end). Absent when it gave the Shop nothing. */
  stir?: [number, number];
  /** What this repeat alone gave the board (a repeat nested inside it keeps its own). */
  gains: { uid: string; attack: number; health: number }[];
  /** Cards that arrived on the board or in hand during it. */
  arrivals: string[];
}

/** One shop cue: a body that died, or an Echo that triggered. `uid` is the minion it happened to — already
 *  gone from the board for a death, which is why the UI keeps a last-known-position cache. */
/** One equip cue: a body granting its Equipment, on play or at the Start-of-Turn rebuild. */
export interface EquipFx {
  /**
   * `equip`   — a fresh grant (the full animation),
   * `reequip` — the turn-start refresh (one per EQUIPMENT, not per source — owner ruling 2026-08-28),
   * `use`     — an activation: the Equipment's own effect, travelling from the slot to what it was cast on.
   */
  kind: 'equip' | 'reequip' | 'use';
  uid: string;
  cardId: string;
  /** `use` only: the Equipment that fired, so the UI can look up its authored FX and SFX. */
  equipmentId?: string;
  /** `equip` from a RUNE (rune-owned Equipment, owner ruling 2026-10-07): the rune that granted it. There is no
   *  body, so the UI starts the full equip animation from THIS rune's badge in the rune rack instead of a card
   *  (`uid` is then `rune:<runeId>`, which names no board body). */
  runeId?: string;
  /** `use` only: what it was cast on — the travel destination. Absent for an untargeted Equipment. */
  targetUid?: string;
  /** `use` only: the Shop spells this activation cast (Pourman's Keg → its random Ale), in cast order. The UI
   *  plays each one's authored cast presentation from the slot — the same path a hand-cast Ale takes. */
  spellIds?: string[];
  /** `use` only, and only for an Equipment flagged `useFxTargetsBuffed` (Spiritbinder): how much `targetUid`
   *  gained from THIS fire. The UI withholds exactly this much until the def lands on it, so the beam reads as
   *  the cause of the numbers. Carried rather than re-derived: the recipient's buff ledger is a run total, and
   *  an Amplified activation buffs the same body twice — as TWO cues, one per fire (owner 2026-09-22: "one beam
   *  per fire"), so neither survives division. */
  buffAttack?: number;
  buffHealth?: number;
}

export interface ShopDeathFx {
  /** `death` — the body dies (dissolve / skull); `echo` — its Echo fires; `rise` — a RISEN body has returned
   *  (the new uid): the UI plays combat's reborn re-form on it (owner 2026-09-09). */
  kind: 'death' | 'echo' | 'rise';
  uid: string;
  cardId: string;
  /** Death only: the body will Rise. Since 2026-09-09 it dies in full anyway — the return is the `rise` cue. */
  rise?: boolean;
  /** `rise` only: the return was a REBIRTH (`RB`), not a Rise — the UI plays the phoenix flame, not the aqua
   *  re-form (owner 2026-09-26; combat's twin is `reborn { rebirth: true }`). */
  rebirth?: boolean;
}

export interface RubyLandedFx { uid: string; count: number; }

/**
 * One BOUNCE hop for the UI's `spell-bounce` / `ruby-bounce` defs (owner ask 2026-09-15): a spell or Ruby was
 * RE-CAST onto a DIFFERENT body as a consequence of the cast that landed on `fromUid` — Star Crash's random
 * friend, Crash Course's two Celestials, Reflector's spread, Rune of Distillation (a Shop offer → your left-most),
 * Rune of Redirection (left-most → right-most), Rune of the Conduit / Candle Conduit / Resonance Idol's extra Ruby.
 * ONE entry per (from → to) cast, never batched, so a doubled hop is countable at the signal. `fromUid` may be
 * a SHOP offer's uid (Distillation, Star Crash on the Starform token); `toUid` is always a board minion.
 * Presentation only — nothing in the sim reads it back; cleared per action, seq-bumped per record. A same-target
 * recast (Mirrorwing, Resonance, Prismcaster) is NOT a bounce and records nothing here (owner ruling).
 */
export interface BounceFx { kind: BounceKind; fromUid: string; toUid: string; }

/** What fired a Start of Turn beat — the thing the UI pulses first (R-SOT-BEAT-01): the hero-power button, the
 *  minion's own medallion, a rune or quest badge, the Equipment slot + its source body, or (a Gift, which has no
 *  standing node) nothing but the consequence itself. */
export type SotBeatSource =
  | { kind: 'hero'; id: string; label: string }
  | { kind: 'minion'; uid: string; cardId: string; label: string }
  | { kind: 'rune'; id: string; label: string }
  | { kind: 'quest'; id: string; label: string }
  | { kind: 'equipment'; uid: string; cardId: string; equipmentId?: string; label: string }
  | { kind: 'gift'; id: string; label: string };

/** One START OF TURN beat (R-SOT-BEAT-01, owner 2026-09-27: "yes they all need their own beat, and the timer/turn
 *  shouldnt start until after they complete"): ONE firing source and everything it produced, in the order the sim
 *  applied it. The UI plays the batch after the return-to-shop wipe: per beat the source pulses, then each gain lands
 *  on its recipient (the shown stats rise on that beat, not under the curtain), then each new card arrives (hand /
 *  board / shop). Presentation only — nothing in the sim reads it back; cleared per action, seq-bumped per beat.
 *  Every consequence list is a DIFF measured around the source (`recordSotBeat`), so a source needs no wiring of
 *  its own to be presented. */
export interface SotBeatFx {
  source: SotBeatSource;
  /** Board recipients' stat gains (the real deltas). */
  gains: { uid: string; attack: number; health: number }[];
  /** Cards that arrived in the HAND this beat (uids, in arrival order). */
  handGrants?: string[];
  /** Bodies that arrived on the BOARD this beat (a summon, an overflowed grant). */
  summons?: string[];
  /** Offers that arrived in the SHOP this beat (Rune of First Light's Starform). */
  shopAdds?: string[];
  /** Board bodies turned golden this beat (Rune of the Pendant). */
  gilds?: string[];
  /** Keywords board bodies GAINED this beat (R-FX-KEYWORD-ORIGIN-01): the UI sends each one's beam from the source. */
  keywords?: { uid: string; keyword: Keyword }[];
  /** Gold gained this beat (Rune of the Treasure Map, a Commission). */
  gold?: number;
  /** Discovers (open or queued) this beat raised — the overlay opens after the last beat. */
  discovers?: number;
  /** Rune pulses (`runeProcs` increments) this beat made, by rune id — the badge bursts on the beat's pulse. */
  procs?: Record<string, number>;
  /** The Shouts a Drakko made go off again inside this beat (R-DRAKKO-BEAT-01): their gains and arrivals are also in the
   *  lists above, and the UI lands them on their own repeat. */
  shoutAgain?: ShoutAgainFx[];
  /** The Echoes a Sylus made go off again inside this beat (R-SYLUS-ECHO-AGAIN-01): their gains and arrivals are also in
   *  the lists above, and the UI lands them on their own repeat. */
  echoAgain?: EchoAgainFx[];
  /** The per-action buff-FX records this beat captured (the SAME objects `recruitBuffFx` holds), so the settle wave
   *  can leave them to the beat. */
  buffFx?: BuffFxEvent[];
  /** Where `buffFx` starts in the turn's `recruitBuffFx`, so a repeat's slices can be read against it. Only with a repeat. */
  buffFxAt?: number;
  /** What this beat gave the Shop's minions (the SAME objects `shopStirFx` holds). */
  stir?: ShopStirFx[];
  /** Where `stir` starts in the turn's `shopStirFx`, so a repeat's slice can be read against it. Only with a repeat. */
  stirAt?: number;
  /** The equip cues this beat stamped (the SAME objects `equipFx` holds): the rebuild's re-equip ring. */
  equipFx?: EquipFx[];
}

/** Record one bounce hop on the per-action `bounceFx` channel. A no-op when both ends are the same body — the
 *  bounce cue is CROSS-TARGET ONLY (owner ruling 2026-09-15); same-target recasts get their own cue later. */
export function recordBounceFx(s: RunState, kind: BounceKind, fromUid: string, toUid: string): void {
  if (fromUid === toUid) return;
  s.bounceFx = [...(s.bounceFx ?? []), { kind, fromUid, toUid }];
  s.bounceFxSeq = (s.bounceFxSeq ?? 0) + 1;
}

/**
 * THE CAST-PREVIEW CHANNEL (owner ask 2026-09-23): a spell CAST BY A RUNE OR BY A MINION — never by the player
 * from hand or shop — so the UI can float that spell's own card preview above its caster for a moment ("have a
 * copy of the spell that gets cast pop up above the rune when it is cast … this should become the norm, when a
 * spell or something is cast or triggered from runes and minions"). Presentation only: nothing in the sim reads
 * it back. Modelled on `bounceFx`: appended by `castSpell` when an actor is on the recruit cast-actor stack,
 * cleared per action at the top of `reduce`, seq-bumped per record so the watcher can dedupe. `phase` says which
 * player the record belongs to: `recruit` records ride the action-level watcher; `endOfTurn` records commit inside
 * `faceOmen` after the phase has flipped, so they ride the End-of-Turn beats (`EotStepFx.casts` / the
 * `spellResolved` consequence) instead — the same split `lassoFx` makes.
 */
export type CastFxSource =
  | { kind: 'minion'; uid: string; cardId: string }
  | { kind: 'rune'; id: string };
/** `mag`: a Dwarven Ale re-cast inside the player's own hand cast carries Edward's x2 / x3 (R-EDWARD-01); absent = 1. */
export interface CastFx { source: CastFxSource; spellId: string; phase: 'recruit' | 'endOfTurn'; mag?: number }

/**
 * THE CAST-AGAIN CHANNEL (R-FX-MULTICAST-DROP-01, owner 2026-12-18): one record per EXTRA resolution of a spell the
 * player sees cast again on the spot it just landed. Two producers: the player's own multiplied play (Yazzus, Nimbus,
 * Spell Thesis: every resolution after the first, `castWithRuneRepeats`), and a "casts again on this" body
 * (Mirrorwing, Crash Course: `recastOn`). One record per fire, so the count is told at the signal.
 * `targetUid`: the board minion or Shop offer it landed on; absent = the spell has no target. `self`: the body it landed
 * on is the one casting it again (Mirrorwing, Crash Course), so that body rings as it gives the spell back.
 * NOT recorded: a repeat RUNE's share (it plays the rune-cast visual from its node), a cross-target spread (the
 * bounce ribbon, `bounceFx`), Rubies and Gifts (their own cast sites). Presentation only; never read by the sim.
 */
export interface RecastFx { spellId: string; targetUid?: string; self?: true; phase: 'recruit' | 'endOfTurn' }

/** Record one extra resolution on the per-action `recastFx` channel. */
export function recordRecastFx(s: RunState, spellId: string, targetUid: string | undefined, phase: RecastFx['phase'], self = false): void {
  s.recastFx = [...(s.recastFx ?? []), { spellId, ...(targetUid ? { targetUid } : {}), ...(self ? { self: true as const } : {}), phase }];
  s.recastFxSeq = (s.recastFxSeq ?? 0) + 1;
}

/** Record one rune-/minion-cast spell on the per-action `castFx` channel. */
export function recordCastFx(s: RunState, source: CastFxSource, spellId: string, phase: CastFx['phase'], mag = 1): void {
  s.castFx = [...(s.castFx ?? []), { source, spellId, phase, ...(mag > 1 ? { mag } : {}) }];
  s.castFxSeq = (s.castFxSeq ?? 0) + 1;
}

/**
 * THE REINFORCING ALE CHANNEL (R-FX-REINFORCING-ALE-01): one record per resolution of an Ale that gives a minion of your
 * most common type, naming exactly the hand cards that resolution put in the hand (`uids`; two or three with Edward
 * Keg-hands, none when the hand was full or there was no type), so the UI can send THOSE cards off the table and leave
 * every other generated card its own arrival. `source` is who cast it: your own hand, a rune, a minion or the Equipment.
 * Presentation only; never read by the sim.
 */
export interface AleRecruitFx { uids: string[]; source: CastFxSource | { kind: 'hand' } | { kind: 'equipment' }; phase: CastFx['phase'] }

/** Record one such resolution on the per-action `aleRecruitFx` channel. */
export function recordAleRecruitFx(s: RunState, rec: AleRecruitFx): void {
  s.aleRecruitFx = [...(s.aleRecruitFx ?? []), rec];
}

/** Which tavern offers VEINSTORM gemmed this action, and whether it was the cast or a refresh re-stamp.
 *  Distinct from `rubyLandedFx` on purpose: Veinstorm gems the whole shop as ONE event (a spanning volley, a
 *  single sound), where a lone Ruby dragged onto an offer is a per-card gem — and only Veinstorm's chokepoint
 *  (`stampVeinstormRubies`) can tell them apart, since both land the SAME 'Ruby' buff. `onRefresh` lets the UI
 *  hold the span a beat on a re-stamp so it lands with the offers rather than before they finish sliding in.
 *
 *  `attack`/`health` is the per-offer Ruby value this action added — UNIFORM across every gemmed offer (the
 *  cast stamps `1 + rubyBonus` to each, a refresh stamps the banked grant to each). Carried so the badge can
 *  withhold EXACTLY what just landed, rather than recovering it from the offer's Ruby-buff total ÷ count —
 *  which is only the average, and so is off on an offer that already carried a Ruby before Veinstorm hit it. */
export interface VeinstormFx { uids: string[]; onRefresh: boolean; attack: number; health: number; }

/** A RUN-WIDE shop buff — "minions in the Shop get +A/+H" landing on every offer at once (Staff of Guel,
 *  Contract Butcher, Soul Defiler, a quest's `shopBuff` reward). `uids` are the offers on screen when it
 *  landed, so a cue can span the row; the aura itself is camera-anchored and does not need them.
 *
 *  Deliberately measured off `tavernBuyBonus`, the run-wide channel, which is what makes this mean ALL shop
 *  units rather than one: Market Tormentor's single-offer Shout rides the per-offer channel and is invisible
 *  here, and Veinstorm's shop gemming was explicitly moved OFF this channel (see `spellBuffShopByRuby`) so
 *  Ruby readers could see its stats — which keeps the gem effects out of this signal for free. */
export interface ShopBuffAllFx {
  uids: string[]; attack: number; health: number;
  /** The card whose effect raised the channel this action, when exactly one did — so a card-authored def
   *  (Enigma's `shop-buff-shout`) can bind to the shop-wide moment (owner ask 2026-09-10). */
  sourceCardId?: string;
}

/** One minion trigger, one spell cast or one rune payout that gave the Shop's minions stats (R-SHOP-STIR-01, `shopStir.ts`), in the order they
 *  went off. Presentation only. Never a Quest, an Equipment or a hero power: those keep their own look. */
export interface ShopStirFx {
  /** `heroPower`: an Ancient gave it, so it leaves the hero power button. */
  kind: 'minion' | 'spell' | 'rune' | 'heroPower';
  /** The minion that gave it (kind `minion`, it may already have left the board), or the minion that cast the spell. */
  sourceUid?: string;
  /** The giver's card: the minion, or the spell. For a rune its own id, for a hero power the hero's. */
  cardId: string;
  /** The rune that gave it (kind `rune`), or that cast the spell. With neither this nor `sourceUid` the player cast it. */
  runeId?: string;
  /** Every minion in the Shop got it (one that got it alone still counts), not picked ones. */
  all: boolean;
  hits: { uid: string; attack: number; health: number }[];
}

/** Croupier Ayse's five rewards. Ordered as the classic suit ranking with the Ace last (owner addition
 *  2026-08-22); the order is not load-bearing (the pick is random) but keeps the reward table, the art slugs
 *  and the UI reading the same way. */
export type CiaSuit = 'hearts' | 'spades' | 'diamonds' | 'clubs' | 'ace';

/** Cassen's commissions (owner rework 2026-11-16): `spell` = Shed, `gold` = House, `discover` = Bridge, `citadel` = Castle,
 *  `fortress` = Zeppelin (the Castle's form from Shop Tier 6). Historical ids: the art and old saves key off them. */
export type CommissionKind = 'discover' | 'gold' | 'spell' | 'citadel' | 'fortress';
/** An ACTIVE commission: what was picked and the wave it matures on. Only ever one at a time. */
export interface Commission { kind: CommissionKind; dueWave: number; }

/**
 * Mark a RUNE as having fired, for its badge's burst + bounce (`runeTriggerFx.ts`).
 *
 * Named by REWARD KIND rather than by rune id because that is what a trigger site actually knows: it has just
 * read a boolean like `s.runeBrew`, which does not remember which rune set it. `runeIdByKind`, recorded at
 * purchase, closes that gap — so a site is one line and cannot name a rune the player does not own.
 *
 * A no-op when the kind was never installed, so calling it unconditionally at a trigger site is safe.
 * Display only: nothing in the sim branches on `runeProcs`.
 */
/** Rune of Slaying's kill threshold (owner balance 2026-09-23: 5, was 6). ONE number for the settle payout and
 *  the badge's `x/N` countdown, so the two cannot drift. */
export const SLAYING_KILLS = 5;
/** Rune of Reinvestment's per-friendly-combat-summon Shop buff (owner balance 2026-09-23: +3/+4, was +1/+1).
 *  Read by the combat-mods builder AND the badge's live readout, so the pill prints what settle will pay. */
export const REINVESTMENT_PER_SUMMON = { attack: 3, health: 4 } as const;
/** Rune of Packcraft's starting grant and its per-summon improvement step (owner rework 2026-09-23). The combat
 *  builder seeds an ungrown run with this; the badge prints the live level. */
export const PACKCRAFT_STEP = { attack: 2, health: 1 } as const;

export function procRune(s: RunState, kind: string, times = 1): void {
  const id = s.runeIdByKind?.[kind];
  if (!id) return;
  procRuneId(s, id, times);
}

/**
 * The same mark, by rune ID directly — for sites that already know which rune they are.
 *
 * `runeThreshold` is why this exists and is not a nicety: EIGHT different runes share that one reward kind
 * (Chorus, Overtime, Infernal Ink, Cindergem, Showcase, Merchant's Chorus, Empty Plate, Gem Dividend), and a
 * player can own several at once. `runeIdByKind` holds one id per kind, so routing them through `procRune`
 * would credit every threshold payout to whichever of them was bought LAST. They are stored as a list, each
 * entry carrying its own `sourceId`, so the id is right there — one stamp at the payout chokepoint covers all
 * eight, correctly attributed.
 */
/** Every rune's display name. Rune buffs label themselves with the rune's NAME, which is bare since the owner
 *  dropped the "Rune of" prefix (2026-10-22: "let's remove 'rune of' for all the runes, so they just show the
 *  rune name"), so the label alone no longer says "rune": the name set does. */
const RUNE_BUFF_LABELS: ReadonlySet<string> = new Set([...RUNES, ...EPIC_RUNES, ...ARCHIVED_RUNES].map((r) => r.name));

/** Is this buff `source` label a RUNE's? A rune buff is labelled with the rune's display name; a save, snapshot
 *  or fixture from before 2026-10-22 still carries the old `'Rune of …'` label, and a few generic grants label
 *  themselves plain `'Rune'`, so the prefix stays recognised.
 *  Used to drive the `rune-buff-unit` FX on any minion a rune buffs (owner ask 2026-08-19). Cheap string test —
 *  buffs carry their source label on `card.buffs`. */
export function isRuneBuffSource(source: string): boolean {
  return source.startsWith('Rune') || RUNE_BUFF_LABELS.has(source) || source === 'Twin Sun Oath';
}

/** SHOP DAMAGE IN THE LEDGER (owner report 2026-10-22, R-LEDGER-SHOP-DAMAGE-01): Shop damage to your own minions
 *  is permanent (a Shop-fired Fel Spikes Echo / Gasket Rally sprays YOUR non-Demons, owner ruling 2026-08-04), so the
 *  Health it takes away is recorded on `card.buffs` as its own negative row, labelled `<source> (damage)`, and the
 *  inspect breakdown adds up to the Health the card shows. Before this, a body that took 800 Shop damage while Rad
 *  Rachel gave it +802 showed "Rad Rachel +1604/+802" over a 16 Health badge. A damage row is NOT a buff stack:
 *  stack counters (Celestial Crucible) and buff tallies skip it via `isShopDamageRow`. */
export const SHOP_DAMAGE_SUFFIX = ' (damage)';
export function isShopDamageRow(source: string): boolean {
  return source.endsWith(SHOP_DAMAGE_SUFFIX);
}
/** Record `amount` Shop damage dealt to `card` by `source` (a name) as one more hit on its damage row. Writes the
 *  ledger only: the caller has already taken the Health off. Never routed through `addBuff`, so no gain mirror
 *  (Sable's bond, Xerox, Shared Spoils) or Attack-gain watcher sees a loss as a gain. */
export function recordShopDamage(card: { buffs?: CardBuff[] }, source: string, amount: number): void {
  if (amount <= 0) return;
  const label = `${source}${SHOP_DAMAGE_SUFFIX}`;
  card.buffs ??= [];
  const row = card.buffs.find((b) => b.source === label);
  if (row) { row.health -= amount; row.count += 1; }
  else card.buffs.push({ source: label, attack: 0, health: -amount, count: 1 });
}

/** Total rune-sourced buff magnitude (Σ attack+health) on a card — the diff of this across an action is what
 *  tells the UI a rune just buffed the minion. */
export function runeBuffMagnitude(card: { buffs?: { source: string; attack: number; health: number }[] }): number {
  let m = 0;
  for (const b of card.buffs ?? []) if (isRuneBuffSource(b.source)) m += b.attack + b.health;
  return m;
}

/** Coerce a once-per-turn latch that GREW into a use counter (rune duplicate stacking, 2026-08-27) — older
 *  saves hold `true` for "used once"; new writes hold the count. */
export function gateUses(v: number | boolean | undefined): number {
  return typeof v === 'number' ? v : v ? 1 : 0;
}

/** A SEASON 1 FORK HOLDS ITS BASE'S PLACE (set 6): code names a shipped rune id (`rune_warm_up`), the run may hold the fork
 *  (`s6_rune_warm_up`). The id of the copy this run actually holds, so its badge pulses and its casts are its own. */
export function heldRuneId(s: Pick<RunState, 'runeStacks' | 'ownedRunes'>, id: string): string {
  const fork = SEASON1_FORK_PREFIX + id;
  const held = (x: string): boolean => (s.runeStacks?.[x] ?? 0) > 0 || !!s.ownedRunes?.includes(x);
  return !held(id) && held(fork) ? fork : id;
}

export function procRuneId(s: RunState, rawId: string | undefined, times = 1): void {
  // `id` is optional because a threshold entry restored from an older save may predate `sourceId`; an
  // unattributable proc is simply not stamped rather than crashing the shop.
  if (!rawId || times <= 0) return;
  const id = heldRuneId(s, rawId);
  s.runeProcs = { ...(s.runeProcs ?? {}) };
  s.runeProcs[id] = (s.runeProcs[id] ?? 0) + times;
}

/** One run-state field's share of a hero-power rune's footprint (`RunState.heroGrantRune`): a NUMBER it added
 *  (`n`, subtracted back), a value it SWITCHED ON from nothing (`set`, removed), ENTRIES it pushed onto a list
 *  (`items`, spliced back out), or, for a record it wrote into, the same per sub-key (`sub`). */
export type HeroGrantDelta =
  | { n: number }
  | { set: true }
  | { items: unknown[] }
  | { sub: Record<string, HeroGrantDelta> };

/** What a hero-power rune switched on when it was applied — see `heroGrant.ts`. */
export interface HeroGrantRuneFootprint {
  runeId: string;
  fields: Record<string, HeroGrantDelta>;
}

/** ROSSLER's three faces (owner 2026-12-03): the turn-4 Choose One of his hero power. */
export type RosslerFace = 'handsome' | 'intelligent' | 'charming';

export interface RunState {
  seed: number;
  /** MEDAL RANK (2026-09-20): the run's stable RANKED identity — a client-minted UUID stamped on a rated
   *  lobby at creation and persisted with the save, so a retried settlement always names the same run and
   *  the server's `rank_results` ledger dedupes it. Absent on runs from before medals (and on every run the
   *  sim itself creates — `createRun`/`createLobbyRun` never mint one, so seeds stay the only determinism
   *  input); `rankedRunIdOf` then falls back to `String(seed)`, the pre-medal identity. */
  runId?: string;
  /** MEDAL AT GAME START (owner 2026-10-06): the player's medal when this RATED lobby started, stamped by the UI
   *  beside `runId` and never changed, so it survives Save & Quit and cloud resume even after a rank change elsewhere.
   *  Read for telemetry (`rankAtStartForTelemetry`, R-TELEMETRY-RANK-01) and by the UI's Gold Fuse for its threshold
   *  (`fuseGoldOf`, R-TIMER-FUSE-02, owner 2026-11-01: Bronze/Silver 10, Gold 7, Platinum/Diamond 5, Ascendant 3);
   *  nothing in the sim reads it. Absent on unrated / practice / older runs (their fuse stays at 10). */
  medalAtStart?: RankMedal;
  /** RANK AT GAME START (owner 2026-10-06, R-TELEMETRY-RANK-01): the fuller snapshot pinned beside `medalAtStart`
   *  (medal, division, points, rating, season) by the same UI call, under the same gate, and never changed. Only the
   *  run's telemetry upload reads it (`rankAtStartForTelemetry`, into `derived.rankAtStart`) so the real Bronze top-4
   *  rate can be measured. Absent on unrated / practice / tutorial / gauntlet / older runs. */
  rankAtStart?: RankAtStart;
  /** Game mode — see `RunMode`.
   *  'ascent' (the scored climb) or 'practice' (the SAME course — any hero, unlimited health,
   *  3× shop timer — so it reads identically to Ascent; ends at `courseRounds` regardless of W/L, unscored).
   *  Absent = 'ascent'. */
  mode?: RunMode;
  /** Scene Builder sandbox (dev). Runs on the `practice` mode mechanics (unscored, generous timer) but is
   *  launched as its own thing from the title, and mounts the Scene Builder control panel. Additive flag so
   *  it needs no new RunMode + no mode-switch audit. Absent = a normal run. */
  sandbox?: boolean;
  /** GOD MODE practice run (owner 2026-10-08). Always paired with `sandbox: true` (the write barrier: no save, upload,
   *  XP, replay). Gates `godPrint` / `godGrantRune` and every God Mode UI behaviour. See `godMode.ts`. */
  godMode?: true;
  /** ANCIENTS (proof of concept, owner 2026-09-25): the Scene Builder turns this on for Set 3 runs only. Off (absent)
   *  on every lobby / practice / normal run, and then nothing in `ancients.ts` reads or writes anything. */
  ancientsEnabled?: boolean;
  /** The Ancient meter / offer / pick (see `ancients.ts`). Plain serialisable data; absent unless enabled. */
  ancients?: AncientsState;
  /** Scene Builder sandbox (dev): the wave whose `servedBoards` entry the RIG authored (the "Next enemy"
   *  dummies, "+ add enemy", or a click-to-edit of the foe row). A sandbox is a LOBBY run since 2026-09-09, and
   *  a lobby fight normally serves the paired seat's board, not the `servedBoards` pin — the pin is also
   *  stamped by the reducer's turn-boundary pool pick, so its mere presence cannot mean "the rig wants this".
   *  This marker is what tells `faceOmen` to serve the pin instead of the seat, for THIS wave only. Absent or
   *  stale (an earlier wave) = fight the lobby foe as normal. Plain data, so it survives export/import. */
  sandboxFoeWave?: number;
  /** Practice options (owner ask 2026-08-24): the knobs chosen on the Practice setup screen, pinned onto the
   *  run at creation. Absent on every non-practice run (and on a default-options practice run). Read by the
   *  lobby (bot vs recorded opponents), the reducer (health → invulnerability + curtain), and the shop (tribe
   *  surge). Plain data, so it serializes with the run. See `PracticeConfig`. */
  practiceConfig?: PracticeConfig;
  /** COSMETICS (skins v1, owner 2026-09-28): the player's equipped skins, RECORDED when the run starts (handoff
   *  §5.6 / §13). Display only: nothing in the sim reads it for an outcome. It travels with the save, the replay
   *  shop frames (every RunState key does) and, scoped to the board, into every `BoardSnapshot` this run captures,
   *  so opponents, replays and history show the skins worn in THIS run, never anyone's current loadout. Absent on
   *  every run from before skins, and on runs the sim creates itself: default art. */
  cosmetics?: RunCosmeticSnapshot;
  /** Current wave (Altitude). Score = waves survived. */
  wave: number;
  /** Result of each combat resolved this run, in order — drives the end-screen W-L-W summary. */
  history: CombatOutcome[];
  /** Par (A2): the target number of scored wins for this run — cover or beat it. Set at run start (static
   *  today; becomes rating-driven with the career system). See `lineResult`. */
  line: number;
  phase: Phase;
  embers: number;
  maxEmbers: number;
  /** Permanent max-Gold bonus ABOVE the per-wave curve/cap (Shop License's `gainMaxGold`). Unlike a raw
   *  `maxEmbers` bump — which the per-wave `Math.max(maxEmbers, min(cap, …))` re-levels to the cap when it's
   *  below it — this is added on top of the capped value every turn, so a below-cap grant stays permanent. */
  maxGoldBonus?: number;
  /** How many times each `boardBuffImprove` Quest Reward has paid this run, by card id (Gilligan, owner 2026-12-15:
   *  "every future Gilligan (or a reset Gilligan) will improve by 5/5 each time"). A Gilded payout counts 2. Absent = 0. */
  questBuffImprove?: Record<string, number>;
  /** Total max-Gold Soulsman has earned this run (cumulative across combats) — surfaced on Soulsman's
   *  card as a "gained X Gold" metric. Absent on old saves = 0. */
  soulsmanGold?: number;
  /** Run-wide Imp buff (Fodder Feeder / Ritualist / Bane stack it). Applied to every friendly Imp in combat
   *  (imps are combat-summoned tokens — Brood Matron / Imp King), so the bonus follows them. Absent = 0/0. */
  impBuff?: { attack: number; health: number };
  /** Extra Gold granted at the start of next turn (Hoarder's Battlecry / Safety Deposit Box / Robin's
   *  Spoils). Consumed when the next recruit turn's Gold is set, then cleared. Absent = 0. */
  bonusEmbersNextTurn?: number;
  /**
   * Set 3 — Thymepiece (owner rework 2026-10-21, was a −1 Gold card discount): "cards sell for +1 Gold for the
   * next 8 seconds" (gilded 16, Amplified doubles). A CLOCK-WINDOW sell bonus: every sale made while it is open
   * pays +`amount` Gold on top of every other sell value (`sellValueOf`, the one sell-price helper).
   *
   * The engine never reads wall time. The activation ACTION carries the turn clock's reading (`clockSeconds`,
   * the UI's `turnClock.get()`), the factory stores `untilClock = clockSeconds − seconds`, and because the
   * clock counts DOWN the window is live while `turnClock > untilClock`. Expiry is the `sellWindowExpired`
   * ACTION, dispatched by the same UI tick loop that drives the clock — so whatever pauses the clock (a
   * Discover, a Choose One, an aim, hero select, a frozen modal) pauses the window, and a replay carries both
   * the activation's reading and the expiry as recorded actions. `untilClock: null` means the activation
   * carried NO reading (a headless test, a legacy recording) → live until the turn ends. Cleared at the turn
   * flip, on combat entry, and on a Continue whose saved clock is already past it (`deserialize`).
   */
  sellBonusWindow?: { amount: number; untilClock: number | null };
  /** The recruit clock reached 0:00 this turn (owner 2026-09-30, R-TIMER-LOCK-01). Set by the `shopClockExpired`
   *  ACTION the UI's tick dispatches (the engine never reads a clock), cleared at the turn flip. While set, the
   *  reducer refuses every action `SHOP_CLOCK_POLICY` marks locked (buy / sell / play / roll / upgrade / hero power /
   *  Equipment / Henchman). Absent = the clock is still running (or the run is untimed). See `shopClock.ts`. */
  shopClockExpired?: boolean;
  /** Set 2 — Mushy: a charge to copy the FIRST spell you cast on/after `activateWave` (= the wave
   *  AFTER the Echo fired, so "next turn" is exact whether it died in combat or was re-fired in recruit).
   *  `count` copies (golden 2, multiple Scalefeathers sum). Spent + cleared by that first cast. */
  nextTurnSpellCopies?: { activateWave: number; count: number };
  /** Quick Sale: extra Gold added to the NEXT minion sold this turn (added on top of its sell value, then
   *  cleared). Also cleared at turn end if unused ("this turn"). Stacks if cast twice. Absent = 0. */
  nextSellBonus?: number;
  /** Marked Target: the FOE's RIGHT-MOST minion enters the next combat with Taunt. Rides
   *  `questMods.markFoeRightmostTaunt` (so a served snapshot carries it too) and is applied by `simulate`; spent
   *  in `settleCombat`. One fight only. Absent = off. */
  markEnemyRightmostTaunt?: boolean;
  /** Open the Gates: Imps banked to enter the NEXT combat on this board (up to the 7-slot cap). Rides
   *  `questMods.bankedImps`, applied by `simulate`; spent in `settleCombat`. Absent = 0. */
  pendingSCImps?: number;
  /** Farseer's Report: 3 scouted minions from the NEXT opponent's warband, shown in a read-only Discover-style
   *  reveal. Set on cast, cleared on close / at turn start. Stats are the opponent's actual (final, doubled-for-
   *  golden) values; `golden` marks a triple; `buffs` is the opponent's per-source buff breakdown (captured in
   *  the snapshot) so right-click inspect reveals HOW they buffed it. */
  scoutedNextOpponent?: { cardId: string; attack: number; health: number; golden?: boolean; buffs?: CardBuff[] }[];
  /** Pre-emptive Assault: the player's board attacks first in the NEXT combat, overriding the
   *  more-minions initiative rule (ties included). One-shot — cleared in `settleCombat`. */
  attackFirstNext?: boolean;
  /** Rallying Offensive: your Rally effects trigger twice in the NEXT combat. One-shot — does not stack
   *  (a bool), cleared in `settleCombat`. */
  rallyDoubleNext?: boolean;
  /** Nimbus: EXTRA casts banked for the NEXT Tavern spell — +1 per Battlecry fire (+2 if Nimbus was golden).
   *  ADDITIVE, not a multiplier (owner 2026-07-24), which is what lets it ACCUMULATE: Drakko fires the
   *  Battlecry twice, so two Nimbus fires bank +2. The old `nextSpellMult` SET a multiplier, so a second fire
   *  just re-set the same value and Drakko did nothing for it.
   *  Read by `spellCasts` (added to the multiplied total), spent by the reducer on the next real
   *  (non-singleCast) spell cast; persists across turns until used (NOT cleared at settle). */
  nextSpellExtraCasts?: number;
  /** ROYAL EDICT (Vellum's Equipment, Set 3 T7, owner 2026-10-23): "your next 3 spells cast from hand this turn cast an
   *  additional time". `edictCharges` = hand casts still covered; each covered cast adds `edictExtra` casts (ADDED, like
   *  Nimbus). Read by `nextSpellExtra` beside `nextSpellExtraCasts`, spent one charge per hand cast by
   *  `spendNextSpellCharge` at every site that spends Comet's charge. Cleared at the turn boundary ("this turn"). */
  edictCharges?: number;
  edictExtra?: number;
  /** Starpath Vendor: +A/+H banked for the NEXT Shop spell. Folded into `spellAttackBonus` / `spellHealthBonus`
   *  (so every stat spell and its preview read it like spell power) and spent by the reducer on the next real
   *  Shop-spell cast. Gifts and Rubies are not Shop spells: `castSpell` hides it from a Gift, `rubyStatBonus`
   *  subtracts it. Additive across fires; persists across turns until used. */
  nextSpellBonus?: { attack: number; health: number };
  /** Gold spent during the CURRENT recruit turn (buys, rerolls, tier-ups, hero powers) — Patch Job scales off
   *  it (+3/+3 per 7 Gold). Accrued in `spendGold`, reset to 0 each turn in the wave-advance. Distinct from
   *  the lifetime `goldSpent` career stat. REAL Gold: a mechanic that COUNTS Gold spent reads
   *  `countedGoldSpentThisTurn` (goldSpent.ts) instead, which adds Big Spender's extra count. */
  goldSpentThisTurn?: number;
  /** BIG SPENDER (owner 2026-11-17: "all spend mechanics should function in the same way"): the EXTRA Gold this turn's
   *  spends counted for, on top of the real `goldSpentThisTurn` (x2 adds the spend once more, x3 twice). Only
   *  `spendGold` writes it; reset with the per-turn tallies. Read through `countedGoldSpentThisTurn`, never alone. */
  goldSpentExtraThisTurn?: number;
  /** Set 2 — Ales CAST this turn (Chef Gary Toast scales off it). Reset with the other per-turn tallies. */
  alesCastThisTurn?: number;
  /** Set 2 — cards PLAYED this run, cumulative. Mountainbond's "after you play 8 cards" is a running total, not
   *  a per-turn one, so it can't ride `playedThisTurn` (which clears every turn). */
  cardsPlayedTotal?: number;
  /** RUN-WIDE "X or Y played this game" tallies (Vaultkeeper, owner 2026-10-20: "i want this mechanic to be active even
   *  when the card is not on board or in hand or in shop"). Keyed by a sorted `tribes` union (`dragon+dwarf`), one
   *  key per union some card's `tribePlayedGainSelfImproving` reads; a minion played from hand that is ANY of the
   *  union's types adds 1 (a dual-type or All-types body once). Counted from the start of the game whether or not a
   *  reader is owned, so a late copy arrives improved. Read via `tribeUnionPlaysOf`. Absent = 0. */
  tribeUnionPlays?: Record<string, number>;
  /** Set 2 — cards bought THIS turn (reset each wave). Threaded into combat for Frenzied Excavator's
   *  Start-of-Combat "play 1 Ruby per 4 cards bought this turn" scaler. Absent = 0. */
  cardsBoughtThisTurn?: number;
  /** Minion cardIds PLAYED this recruit turn (normal plays) — Pack Leader (SoC, via a simulate param) and
   *  Spirit Worgen (End of Turn) scale off "Beasts/Dragons you played this turn". Reset each turn. */
  playedThisTurn?: string[];
  /** Set 2 — card ids SOLD this turn, in sell order (the symmetric twin of `playedThisTurn`). Voicekeeper
   *  reads it to tell "the FIRST Dragon you sell each turn" from later ones. Appended BEFORE the `minionSold`
   *  notify, so a watcher sees the sale it's reacting to already recorded. Reset each turn. */
  soldThisTurn?: string[];
  resolve: number;
  maxResolve: number;
  /** Armor — extra effective HP on top of Resolve. Loss damage chips Armor first, then Resolve; it doesn't
   *  regenerate (no heal touches it). Set from the hero at run start. `maxArmor` is the starting value, kept
   *  for the HUD's stacked HP bar. */
  armor: number;
  maxArmor: number;
  tier: number;
  upgradeCost: number;
  frozen: boolean;
  shop: ShopCard[];
  /** The single tavern spell offered on the right of the shop (always present). */
  spell: ShopCard | null;
  /** Spells cast this run — drives spell-tracking minions. */
  spellsCast: number;
  /** Spells cast this turn (reset each wave) — scales Spirit Worgen's per-summon buff. */
  spellsThisTurn: number;
  /** SHOP spells cast this turn (R-SHOPSPELL-01: the set's Shop-spell pool, Ales included; never a Ruby, a Clue or
   *  other Gift, or a token spell), reset each wave. Cinderchef's Rally reads it (owner 2026-11-15). Absent = 0. */
  shopSpellsThisTurn?: number;
  /** Shop spells BOUGHT on `wave` (both buy paths, ticked by `applySpellBought`; a Ruby never counts). Read through
   *  `shopSpellsBoughtThisTurn`: a new wave reads 0 with no reset, and an old save (absent) reads 0. THE one "first Shop
   *  spell you buy each turn" count: Scrollz's discount and Emissary x Fortune's free spell both read it. */
  shopSpellBuys?: { wave: number; n: number };
  /** Set 2 — the run's Ruby STRENGTH: the extra Attack/Health every NEW Ruby is minted with, on top of the
   *  base 1/1 (raised by "Your Rubies gain +X"; future Rubies only, never retroactive). Absent = base 1/1. */
  rubyBonus?: { attack: number; health: number };
  /** Set 4 WHISPERS — each improving Whisper's run-wide improvement, by Whisper card id (Runebind: "+2/+2. Improve
   *  this." raises its entry by the improve every cast, shared by EVERY copy, held, future or granted by a later
   *  Tolan). Read at cast, so a Whisper in hand is live by construction. Absent = 0. */
  whisperImprove?: Record<string, number>;
  /** Set 3 — the run's CLUE value above the base 1/1: every Clue cast grants `1 + clueBonus`, then raises it by
   *  one ("Improve your Clues by +1/+1"). Read at cast, so Clues in hand are live by construction. Absent = 0. */
  clueBonus?: number;
  /** Set 3 Spirits — the SHARED Reveler value: what selling ANY Reveler pays right now (Flame → Attack, Tide →
   *  Health, Grove → both), raised by one by every Reveler sold. Absent = 1 (the printed base). */
  revelerX?: number;
  /** Set 3 Spirits — Festival Treasurer: Gold off the NEXT Spirit bought this turn (stacks to its cap). Spent by
   *  that buy; cleared at the turn flip. */
  spiritDiscount?: number;
  /** Set 3 Spirits — Grand Procession: the Reveler ids that already returned a copy THIS turn (one per Reveler
   *  type per turn). Cleared at the turn flip. */
  processionReturned?: string[];
  /** Set 3 Spirits — the hand-summon mechanic's SHOP twin: hand uids already copied onto the board this turn
   *  (one summon per card per turn; combat keeps its own per-fight set). Cleared at the turn flip. */
  handCopiedThisTurn?: string[];
  /** Rubies cast this run / this turn — the Ruby-only cast counter (NOT `spellsCast`, which is Shop Spells).
   *  Cards that trigger on the umbrella of BOTH read `spellsCast + rubyCasts`. Absent = 0. */
  rubyCasts?: number;
  /** Ruby PLAYS from hand this turn (one per play, however many times it multicasts) — the gate for the
   *  first-N-each-turn extra cast. Reset at turn start (it wasn't until 2026-08-06, which made every
   *  "first Ruby each turn" rune a first-Ruby-each-RUN rune — owner report on Resonance). */
  rubyCastsThisTurn?: number;
  /** How many leading Ruby plays each turn get `rubyFirstExtraCasts` (default 1; Resonance sets 2). */
  rubyFirstCastWindow?: number;
  /** Set 2 quests — run-level EXTRA Ruby casts, additive with Prismcaster's per-minion `rubyExtraCast`.
   *  `rubyExtraCasts` applies to every Ruby (Unstable Riches); `rubyFirstExtraCasts` only to the turn's first
   *  (Gem Circuit), gated on `rubyCastsThisTurn === 0` so reading the count stays side-effect free — the real
   *  cast path spends the freebie by bumping that counter, exactly like Spell Thesis. */
  rubyExtraCasts?: number;
  rubyFirstExtraCasts?: number;
  /** Bane's Presence: every `per` Shouts triggered, buff the shop +attack/+health. `tick` banks the remainder
   *  across turns, so three Shouts spread over two turns still pay exactly once. */
  shopBuffPerShouts?: { per: number; attack: number; health: number; tick: number };
  /** The Endless Verse: every `per` Shouts triggered, clear `spellFirstUsedThisTurn` so the turn's spell
   *  doubler re-arms. `tick` banks the remainder across turns like the other threshold rewards. */
  endlessVerse?: { per: number; tick: number };
  /** Motherlode: on every Ruby gained, cast a copy on `count` random friendly `tribe` minions. */
  /** Armed threshold runes (Cindergem, Infernal Ink, Overtime, the Chorus, the Long Shift, the Showcase, the
   *  Merchant's Chorus). An ARRAY, so several can be held at once and each keeps its own banked remainder.
   *  `usedThisTurn` backs `oncePerTurn`; it resets with the other per-turn tallies. */
  runeThresholds?: {
    /** The rune/quest id that armed this meter. Carried so the HUD can put a live `tick/per` tally on that
     *  specific badge — several threshold runes can be held at once, so a flat list alone can't say which
     *  belongs to which (owner ask 2026-08-03: "runes/quests should all have tally trackers"). */
    sourceId?: string;
    meter: 'gold' | 'spellCast' | 'anySpell' | 'spellCastNonAle' | 'castRuby' | 'cardsBought' | 'cardsPlayed' | 'playDragon' | 'shout' | 'consume' | 'playSpirit' | 'playBeast' | 'whisperFromHand' | 'shopSpellFromHand' | 'refresh' | 'sell'; per: number; tick: number;
    /** Rune of the Secret Exchange (owner 2026-10-21): Shop-spell Discovers opened when the meter trips. */
    discoverSpell?: number;
    /** Rune of Minted Gems (Set 3 design pass): random Rubies per trip. */
    grantRandomRuby?: number;
    /** Rune of Loose Tongues (Set 3 Dragon runes): random Whispers (the gated pool) per trip. */
    grantRandomWhisper?: number;
    /** Last Call (Set 3 Dwarf rune, 2026-10-23): a trip arms `lastCallArmed` (the next Ale cast from hand casts twice). */
    armAleRepeat?: boolean;
    /** Rune of the Whelps (owner 2026-12-11): a `shout` meter never counts a Shout fired by one of these card ids. */
    exceptShoutsFrom?: string[];
    grantGoldNextTurn?: number; resetEachTurn?: boolean;
    grantSpell?: number; grantAle?: number; grantRuby?: number;
    /** Rune of the Deep Feast: exact card ids handed over when the meter trips. */
    grantCards?: string[];
    /** Rune of the Gilded Ledger: cast that many random stat-granting Shop spells when the meter trips. */
    castStatSpell?: number;
    /** Rune of Gemspam: play a Ruby on EVERY friendly minion when the meter trips. */
    rubyAll?: boolean;
    /** Golden Monkey: the card a trip swaps in for a random Shop minion. */
    replaceShopWith?: string;
    /** Gold for Grub: bites per trip (a random friendly Demon eats a random Shop minion). */
    demonConsumeShop?: number;
    /** Balance 9/23 (rune reworks A) — see the `runeThreshold` reward: Gold paid now (the Gem Dividend), a Ruby
     *  improvement (Gemspam), one-of-these cards (Hoardcalling), a random tribe minion (the Dragon's Pantry),
     *  spells cast on the trip (the Spellmarket's Staff of Guel). */
    grantGold?: number;
    improveRuby?: { attack: number; health: number };
    grantOneOf?: string[];
    grantRandomTribe?: Tribe;
    castCards?: string[];
    /** `step` (Compounding Wages) ESCALATES the payout: the grant grows by `step` after every payout, so the
     *  buff written here is mutated in place and the badge prints the CURRENT size. */
    buff?: { target: 'imps' | 'shop' | 'shopRightmost' | 'shopTurn' | 'spells' | 'tribe' | 'tribeBoard' | 'hand'; tribe?: Tribe; attack: number; health: number; step?: { attack: number; health: number } };
    oncePerTurn?: boolean; usedThisTurn?: boolean;
    /** Bubble Crown: a ONE-SHOT threshold — `once` declares it, `spent` records that it has paid. */
    once?: boolean; spent?: boolean;
  }[];
  /** Gold for Grub (Set 2 rune): set to 0 only while a Refresh pays its Gold, so the bites it earns wait for the new row
   *  (`flushGrubBites`). Transient, never persisted past the action. */
  grubBitesDeferred?: number;
  /** Rune of the Brokerage: Ruby Brokers ignore their per-turn cap. */
  runeBrokerage?: boolean;
  /** Rune of the Shared Table: each Ale cast buffs one friendly minion of every type. */
  runeSharedTable?: { attack: number; health: number };
  /** Rune of Redirection: a Ruby on your left-most also casts on your right-most. */
  runeRedirection?: boolean;
  /** Rune of Distillation: a spell cast on a SHOP minion also casts on your left-most board minion. */
  runeDistillation?: boolean;
  /** Rune of Liquidation: selling a minion hands its BONUS stats (everything above its printed base) to the
   *  right-most Shop minion. */
  runeLiquidation?: boolean;
  /** Rune of Facetwright: a Facetwright cast resolves BOTH branches, not the picked one. */
  runeFacetwright?: boolean;
  /** Rune of Duplication: the next Epic rune bought also applies its reward a second time. */
  runeDuplication?: boolean;
  /** Rune of Profit Sharing: whenever you GAIN Gold, buff this tribe wherever it is. */
  runeProfitSharing?: { tribe: Tribe; attack: number; health: number };
  /** Rune of the White Wolf: buying a Shop spell teaches it to a Mage-Pup (shares the Mentor per-turn cap). */
  /** Rune of the White Wolf — how many COPIES are held, each adding one Mage-Pup teach per turn (a count,
   *  not a flag, so Rune of Duplication genuinely grants a second pup — owner ruling 2026-08-06: "white wolf
   *  should give a second pup as if you had 2 mentors"). Legacy saves stored `true`; read defensively. */
  runeWhiteWolf?: boolean | number;
  /** Rune of the Spellstone: a Ruby you cast FROM HAND also counts as a Shop-spell cast (R-SPELLSTONE-01), and every Ruby gains the Shop-spell bonuses. */
  runeSpellstone?: boolean;
  /** Rune of Investment: Rubies minted per minion sold. */
  runeSellRubies?: number;
  runeSellRubiesSold?: number; // Rune of Investment: sells counted toward the every-2 payout
  /** Rune of the Open Market: the first Shop-minion Consume each turn buffs the Shop. `used` resets per turn. */
  runeOpenMarket?: { attack: number; health: number; usedThisTurn?: boolean };
  motherlode?: { count: number; tribe?: Tribe };
  /** Bottomless Banquet: the first Shop-minion Consume each turn eats a second. Reset with the per-turn tallies. */
  consumeDoubleFirstEachTurn?: boolean;
  consumeDoubleUsedThisTurn?: boolean;
  /** Lifetime count of SHOP minions your Demons have Consumed — the `consumeShopMinion` objective's meter.
   *  Separate from the Fodder tally: the two consume mechanics must not fill each other's quests. */
  shopMinionsEaten?: number;
  /** Market Tormentor: the accumulated right-most-SLOT buff. Run-level on purpose — the owner's spec is that
   *  the buff outlives the Tormentor (a Shout, not an aura), stacks across plays, and re-lands on the
   *  right-most minion of every fresh roll. Applied incrementally to the CURRENT shop at Shout time and in
   *  full to each new roll (`applyShopRefreshed`). */
  rightmostSlotBuff?: { attack: number; health: number };
  /** Rune of Beastial Swarm: the current per-Beast-death buff amount (starts 2; Avenge(2) raises it +2 each,
   *  carried across combats). Undefined until the rune is held; the combat builder defaults it to 2. */
  beastialSwarmLevel?: number;
  /** Rune of Packcraft (owner rework 2026-09-23): the current per-combat-summon grant (starts +2/+1, grows by
   *  the step on every friendly summon, carried across combats). Undefined until it first grows; the combat
   *  builder defaults it to `PACKCRAFT_STEP`. */
  packcraftLevel?: { attack: number; health: number };
  /** Rune of the Display Case: the accumulated LEFT-most-slot enchant (Market Tormentor's mirror of
   *  `rightmostSlotBuff`), re-landed on the left offer each roll by `applyShopRefreshed`. */
  leftmostSlotBuff?: { attack: number; health: number };
  /** Endless Inventory: after each shop refresh, buff the shop — and improve the magnitude by `step` every
   *  `per` refreshes. `grown` is the accrued improvement, `tick` the progress toward the next step. */
  shopBuffOnRefresh?: { attack: number; health: number; step: number; per: number; grown: number; tick: number };
  /** Rune of the Wheel (`shopAuraGrowing`): the standing shop aura's growth meter. The BASE +A/+H landed in
   *  `tavernBuyBonus` when the rune was bought; each refresh ticks this, and every `per`-th adds +step/+step
   *  more to the same channel. `grown` is display-only (the live "+X/+X now" on the badge). */
  shopAuraGrow?: { step: number; per: number; tick: number; grown: number };
  /** Chrono Staff: this turn's End-of-Turn effects fire one extra time (a per-turn flag — stacks with
   *  Chronos, not with itself). Set on cast, reset at the next turn start. Absent = false. */
  extraEotThisTurn?: boolean;
  /** Steward of Spells: the id of the most recent spell cast this run (persists across turns until the next
   *  cast). Absent until a spell is cast. */
  lastSpellCastId?: string;
  /** Runesnout Archivist's journal — the first Shop spell cast on each turn an Archivist was on the board,
   *  in order. Its Echo casts every one of them. Run-lifetime; `rememberedThisTurn` is the per-turn latch. */
  rememberedSpellIds?: string[];
  /** Runesnout Archivist: whether this turn's entry is already recorded (cleared each `faceOmen`). */
  rememberedThisTurn?: boolean;
  /** The last Shop spell cast THIS TURN (reset each wave) — Recaller's copy target. Distinct from
   *  `lastSpellCastId`, which is run-lifetime (Steward of Spells): Recaller's printed rule says "this turn",
   *  and reading the run-lifetime field made it copy LAST turn's spell on a turn where none was cast. */
  lastSpellThisTurnId?: string;
  /** The FIRST SHOP spell (R-SHOPSPELL-01: never a Ruby, a Gift or a Clue) cast THIS TURN, reset each wave. Rossler's
   *  Intelligent face copies it at End of Turn (owner 2026-12-03; "the first spell", owner 2026-12-06, was the last). */
  firstShopSpellThisTurnId?: string;
  /** Player-side Deathrattles triggered across the whole run — Grim's buff scales with this. */
  deathrattlesTriggered: number;
  /** Triples (goldens) formed across the whole run — captured in board snapshots as opponent intel. */
  triplesMade: number;
  /** Total Gold spent across the run (buys, rerolls, tier-ups, hero powers) — a career/post-run stat. REAL Gold:
   *  a mechanic that counts the run's Gold spent reads `countedGoldSpent` (goldSpent.ts). */
  goldSpent: number;
  /** BIG SPENDER: the run's EXTRA counted Gold on top of `goldSpent` (see `goldSpentExtraThisTurn`). */
  goldSpentExtra?: number;
  /** Combat contribution across the run (see `contribution.ts`): per-card attack damage (→ MVP minion) and
   *  mechanic-trigger counts (→ most-triggered mechanic). Accumulated in `settleCombat`. */
  runDamage: Record<string, { name: string; damage: number }>;
  runProcs: Record<string, number>;
  /** True once the just-fought combat's outcome (damage + carry-backs) has been applied, while still in the
   *  combat view — so the Resolve hit lands before returning to the shop. Reset when a combat starts. */
  combatSettled: boolean;
  /** Free rerolls banked (Refreshing Texts) — a roll spends these before charging Mana. */
  freeRolls: number;
  /** Moe: number of upcoming shops that must contain a guaranteed Magnetic offer. Each `rollShop` forces one in
   *  (if none rolled naturally) and decrements this. */
  guaranteedAttachmentShops?: number;
  /** Front to Back's accumulated escalation, INDEPENDENT per stat (owner 2026-07-09): the Attack side lives here,
   *  the Health side in `frontToBackBonusH`. Each cast grants +(step + this + that stat's spell power) and
   *  improves this by (step + that stat's spell power). A missing Health field on an old save heals to 0. */
  frontToBackBonus: number;
  frontToBackBonusH: number;
  /** Front to Back's lifetime cast count — the escalation improves only every OTHER cast (owner 2026-07-13), so
   *  this parity gates the improvement step. Absent = 0. */
  frontToBackCasts?: number;
  /** Fleeting Vigor — a one-shot Start-of-Combat buff banked for the NEXT combat only (your minions enter
   *  that fight at +this). Rides `questMods.fleetingVigor`, applied by `simulate`; spent in `settleCombat`, win or
   *  lose. Absent = none. */
  fleetingVigor?: { attack: number; health: number };
  /** Banked "for the next combat only" keyword grants (Field Maneuvers → Ward/Flurry, Last Stand → Rise,
   *  Executioner's Edge → Critical Strike). Each names a board minion by uid; `questCombatMods` turns it into a
   *  board-index `questMods.bankedKeywords` entry and `simulate` stamps the keyword (and `critChance` for CR) onto
   *  that minion's COMBAT instance, for whichever side holds it. Spent in `settleCombat`, exactly like
   *  `fleetingVigor`. A grant whose minion is gone by combat simply no-ops. */
  pendingCombatKeywords?: { uid: string; keyword: Keyword; critChance?: number }[];
  /** Run-wide Undead attack bonus (Lantern of Souls): your Undead get this much Attack everywhere —
   *  on the board in the shop and in every combat (incl. summoned/Reborn ones). */
  undeadAttackBonus: number;
  /** Run-wide Undead health bonus (Lantern of Souls' spell-power component). Paired with the attack
   *  bonus above and applied to the same Undead in the same places. */
  undeadHealthBonus: number;
  /** Run-wide Undead attack bonus AT BUY TIME (Deathswarmer / Forsaken Weaver): baked into each Undead
   *  card when it's bought, and re-applied on Reborn (Reborn resets to base stats). Separate from
   *  `undeadAttackBonus` (Lantern of Souls) which applies in combat only. */
  undeadBuyAtk: number;
  /** LEGACY run-wide Beast Attack channel (the retired "Beast Aura"): baked into a Beast when it's created, and
   *  re-applied on Reborn/summon (from-base combat bodies). NOTHING FEEDS IT since 2026-09-28 — Beast buffs are
   *  combat-only (owner ruling, R-AURA-03). Still READ so a pre-change in-flight run or recorded snapshot keeps
   *  the value it banked; a new run stays at 0. */
  beastBuyAtk: number;
  /** LEGACY Health sibling of `beastBuyAtk` (pre-2026-09-28 Pack Mentality). Nothing feeds it any more
   *  (R-AURA-03); still read for older runs. Absent-safe (0). */
  beastBuyHp: number;
  /** Squirl Scout's run-wide grant size: each Squirl Scout played raises it +3 (×2 golden). Its Battlecry
   *  gives a random friendly minion +this/+this once per Beast you own. Absent-safe (0). */
  squirlScoutBuff?: number;
  /** Conductor's RUN-WIDE improvement: every Conductor PLAYED from hand adds +2 (× Rune of Mastery) after its own Shout
   *  (owner 2026-12-05, R-CONDUCTOR-PER-PLAYED-01; until then every Shout trigger stepped it), and every Conductor's
   *  Shout grants adjacent minions +(2+this)/+(2+this) (× 2 Gilded), wherever that Conductor is. Absent-safe. */
  conductorBuff?: number;
  /** ORCHESTRAL (Season 1, R-S6-ORCHESTRAL-01): how many times "Improve your Orchestral minions" has happened this run (a
   *  Gilded one counts 2). Each Orchestral minion gives its printed amount plus its OWN improve amount for each. */
  orchestralImproves?: number;
  /** Run-wide Magnetic/Attachment aura (Scrap Herald): your Magnetic minions get +magneticBuyAtk/+magneticBuyHp
   *  everywhere — baked in on creation, re-applied on Reborn/summon. The only tribe-style aura with a Health half. */
  magneticBuyAtk: number;
  magneticBuyHp: number;
  /** Run-wide SPELL POWER: extra +atk/+hp every stat-granting spell grants, on top of the hero's
   *  amplify (Spellbinder). Raised by cards — Cinderwing Matron (+1 Health on play), Skullblade
   *  (+1 Attack per combat death, carried back). Folded into `spellAttackBonus` / `spellHealthBonus`. */
  spellBonus: { attack: number; health: number };
  /** Staff of Guel — a run-wide buff baked onto every minion BOUGHT from the tavern (not Discovered or
   *  conjured). Persists for the rest of the run; stacks (and picks up spell power) if cast again. */
  tavernBuyBonus: { atk: number; hp: number };
  /** PROVENANCE of `tavernBuyBonus`, by source name — "Staff of Guel", "Contract Butcher", "Enigma", "Rune of
   *  Reinvestment", "Rune of Remains", a quest reward… Every writer of the channel credits its source here
   *  (`creditShopBuffSource`), so the SUM of the ledger always equals `tavernBuyBonus` (Doc Bot LAW 4), a bought
   *  minion's buff breakdown names each source instead of a blanket "Staff of Guel", and a rune badge can show
   *  what that rune alone has given (owner ask 2026-09-10). Absent on a legacy save = one unattributed total. */
  tavernBuyBonusSources?: Record<string, { atk: number; hp: number }>;
  /** Veinstorm (Set 2) — the run-wide shop grant that is made of RUBIES, not of generic tavern stats. Same
   *  shape and lifetime as `tavernBuyBonus` (permanent, folded into every present and future offer by
   *  `offerBuyStats`), but the buy path bakes it in under the `Ruby` source so everything that reads "the
   *  Rubies on this minion" — Gemheart Carver's Golem above all — actually sees it (owner 2026-08-06).
   *  Kept as its OWN accumulator rather than reusing `tavernBuyBonus` so a Staff of Guel buff never
   *  masquerades as a Ruby (and vice versa). */
  /** Rune of the Wild Hunt's accrued escalation — PERMANENT across combats (owner fix 2026-08-01). Seeds each
   *  fight's counter and is written back from `playerWildHuntGrown` at settle. Absent until the rune fires. */
  runeWildHuntGrown?: number;
  /** Apples (Choose One) — a one-shot buff folded into the offers of the NEXT tavern roll (refresh or turn
   *  advance), then cleared. Stacks if cast more than once before the next roll. */
  nextShopBuff?: { attack: number; health: number };
  /** TRANSIENT combat-replay preview of Front-to-Back escalation earned mid-fight (owner ask 2026-08-07: the
   *  held card's printed value moves AS the cast happens, not at settle). The replay publishes its FOLD of the
   *  narrations played so far through `combatEscalationPreview`; settle clears it — the REAL gain arrives
   *  through `playerSpellEscalationGain`, so this is display-only and can never double-count. */
  fxEscalationPreview?: { attack: number; health: number };
  /** TRANSIENT combat-replay preview of SPELL POWER gained mid-fight (owner report 2026-09-22: spell text was
   *  "not updating in real time from buffs in combat"). `grantSpellPower` keeps `ctx.spellPower` live inside
   *  `simulate`, but the run's own `spellBonus` is only written at settle — so every spell whose printed value
   *  is greened by spell power sat at its pre-combat number for the whole fight. The replay FOLDS the
   *  simulator's own "+A/+H Spell Power" narrations over the events played so far (`combatBuffDelta`) and
   *  publishes the running total through `combatSpellPowerPreview` — an absolute set, so scrubbing or
   *  skipping the fight lands on the right number. Settle clears it, where the REAL total arrives through
   *  `playerSpellPower`. DISPLAY ONLY — never fold it into
   *  `spellAttackBonus` / `spellHealthBonus`, which the reducer's cast math reads (use the `…Live` helpers). */
  fxSpellPowerPreview?: { attack: number; health: number };
  /** TRANSIENT combat-replay preview of spells cast this fight — Yirin's Attunement counter (and any other
   *  spells-cast reader) ticks live instead of jumping at settle. Cleared at settle, where the REAL count
   *  arrives via `playerSpellsCast`; display-only, so it can never double-count. */
  fxSpellsCastPreview?: number;
  /** TRANSIENT combat-replay preview of Gorun's Blade Mastery ATTACKS this fight — his +N Attack grant and its
   *  "improves every 8 attacks" countdown climb live as his minions swing, instead of jumping at settle. Ticked
   *  by the replay off the `bladeMastery` questTrigger (one per buffed attack); cleared at settle where the real
   *  `bladeAttacks` total lands. Display-only, so it can never double-count. Aevor's kill counter needs no
   *  sibling here — the store already derives a live enemy-death count (`combatEnemyDeaths`, Cassen's), folded
   *  into his pill. */
  fxBladeAttacksPreview?: number;
  /** TRANSIENT combat-replay preview of Squirl Scout's run-wide snowball GROWN this fight (R-TEXT-11, owner
   *  2026-09-26): a combat Squirl Scout Shout improves `squirlScoutBuff` mid-fight, so its printed grant must
   *  move as it fires. Folded from the player's `improve` events that carry `scout`; cleared at settle, where the
   *  REAL growth lands through `playerShoutCarry.squirlScoutBuff`. Display-only (read via `squirlScoutBuffLive`). */
  fxScoutPreview?: number;
  /** TRANSIENT combat-replay preview of the Conductor run-wide improvement GROWN this fight, per side (owner
   *  2026-10-24): folded from `improve` events carrying `conductor`; cleared at settle, where the player's REAL
   *  growth lands through `playerShoutCarry.conductorBuff`. Display-only (read via `conductorBuffLive`). */
  fxConductorPreview?: { player: number; enemy: number };
  /** The same for Orchestral improves (a count), from `improve` events carrying `orchestral`. Read via `orchestralImprovesLive`. */
  fxOrchestralPreview?: { player: number; enemy: number };
  /** TRANSIENT combat-replay preview of FRIENDLY deaths this fight — Cindara's Hoard Avenge (4) tracker ticks
   *  live as her minions fall, instead of being blank in the shop (deaths are combat-internal; there is no run
   *  total). Reset at settle like its spell-cast sibling, so it can never leak into the next fight — a fresh
   *  combat opens at 0, which is exactly the avenge count `simulate` starts each fight from. Display-only:
   *  the real Avenge fires inside `simulate`; this only drives the pill. Counts NON-rise player deaths, the
   *  same bodies `simulate` avenges on (a first Rise returns and is not counted). */
  fxFriendlyDeathPreview?: number;
  /** Fibbsy (Ruby Wealth): activations used THIS turn, reset to 0 each turn. A `usesPerTurn` power fires while
   *  this is below its cap, instead of the plain once-per-turn `heroReady`. */
  heroUsesThisTurn?: number;
  /** Drakko hero: Battlecry minions bought this run (his power grants Drakko the Drummer at 5). */
  drakkoBuys: number;
  /** Chronos hero: End-of-Turn minions bought this run (his Encore quest grants a Chronos at 4). */
  eotMinionBuys?: number;
  /** Cassen hero: enemy minions killed since the last Collision payoff — at 5 it grants a minion of the
   *  board's most common tribe (then subtracts 5). Banks across combats until a minion can be granted. */
  cassenKills: number;
  /** Keshi hero: shop tiers banked toward the next Triple Reward. Every PAID card purchase adds that card's
   *  tier; at 25 Keshi's Crown grants a Triple Reward and this resets to 0 (overflow is discarded, unlike
   *  Cassen's counter which subtracts). Can sit ABOVE 25 while the hand is full — the payout is held, not
   *  spent into nothing. */
  keshiTierPoints: number;
  /** Board power (Σ attack+health) captured at the START of the recruit turn — pins the telegraphed
   *  opponent match for the whole turn, so buying / selling / Hero Power can't re-roll the foe. */
  turnStartPower: number;
  /** Flat reduction to spell purchase costs (min 0) — drives "your spells cost less". */
  spellCostMod: number;
  /** One-shot hint for the UI: Channeling the Devourer's stat projectile (who received it + how much).
   *  Set by the cast, read + cleared by the recruit screen after it animates. */
  devourFx?: { toUid: string; attack: number; health: number; /** Insatiability (Season 1): the extra minions fed. */ alsoTo?: string[] };
  /** VERSUS DUOS (owner 2026-10-25): this run is one teammate of a 2v2 Duos match, so passing is open (`duosPass.ts`).
   *  Absent on every other run. */
  duos?: DuosRunState;
  /** Cards bought but not yet played (Battlegrounds hand). */
  hand: BoardCard[];
  board: BoardCard[];
  /** Which hero is being played (indexes the HEROES registry). */
  heroId: string;
  /** THE HERO RE-ROLL (owner 2026-10-15, R-HERO-REROLL-01): the one re-roll spent on this run's hero select (which
   *  slot, which hero left, which arrived), stamped by the UI when the run is built and never changed. Plain data for
   *  saves, replays and telemetry; nothing in the sim reads it. Absent = no re-roll was used (and on older runs). */
  heroReroll?: HeroReroll;
  /** Per-wave hero power charge (once-per-wave powers like Fortify). */
  heroReady: boolean;
  /** Once-per-game hero powers (e.g. Oner's Gild) flip this and never recharge. */
  heroPowerSpent: boolean;
  /** Indy's Gild: the cumulative `goldSpent` value at which the (spent) Gild charge recharges — set to
   *  `goldSpent + 40` on each use, cleared when the threshold is reached (see `spendGold`). Absent until first use. */
  indyGildRearmAt?: number;
  /** Total hero-power activations this game — gates powers with a `maxUses` cap (Gildmaster: 2 total,
   *  still once per turn). Absent = 0. Never reset (a whole-game budget, unlike `heroReady`). */
  heroPowerUses?: number;
  /** Gambler (Dice): the wave at which the Dice power becomes usable again — set to `wave + roll` on use, so a
   *  big roll pays more Gold but locks the power longer. Absent = usable. */
  heroDiceLockUntil?: number;
  /** Aster the Guide (Preparation, tutorial-only): the wave at which the power recharges — set to `wave + 2`
   *  on use so it fires every other turn, in the Dice-lock style. Absent = usable. */
  preparationLockUntil?: number;
  /** Set on a tutorial run so a restored/resumed run knows which course it is (survives a reload); the UI
   *  coaching layer reads it to rehydrate the controller. Absent on every normal run. */
  tutorialCourseId?: string;
  /** GAUNTLET only: the stage number this run is playing (1–10). */
  gauntletStage?: number;
  /** Scripted shop for a tutorial run: authored offers per wave, per roll (index 0 = the turn-start roll, 1+ =
   *  successive refreshes). When present + `mode === 'tutorial'`, `rollShop` serves these instead of drawing
   *  from the pool — so the course's lessons always have the cards they need, and nothing touches the shared
   *  pool. Plain data (card ids) so a tutorial run stays serializable and resumable. */
  tutorialShopScript?: { minions: string[]; spell?: string }[][];
  /**
   * TUTORIAL Runeforge script (owner ask 2026-08-22: teach runes on rounds 6 and 9). Keyed by WAVE → the rune
   * ids to offer, and whether it is the Epic forge.
   *
   * Scripted rather than drawn, for the same reason the shop is: `drawRuneOffer` picks at random from ~300
   * runes, and a coached step cannot say "this one gives you X" about a card it did not choose. It also keeps
   * the lesson legible — the course offers runes whose text a first-timer can read in one breath.
   */
  tutorialRuneScript?: Record<number, { runes: string[]; epic?: boolean }>;
  /** Which roll of the current wave the scripted shop is on — 0 at turn start, +1 per refresh; reset on wave
   *  advance. Reads `tutorialShopScript[wave-1][tutorialShopRoll]`. Absent = 0. */
  tutorialShopRoll?: number;
  /** Tutorial only: per-wave flag forcing the PLAYER to strike first (index = wave − 1), so a Rally minion
   *  visibly buffs before it swings. Read into the combat config at `faceOmen`. Absent = the normal rule. */
  tutorialAttackFirst?: boolean[];
  /** Tutorial only: per-wave card id to force the enemy's FIRST swing onto (index = wave − 1); '' or absent =
   *  normal random targeting. Read into the combat config at `faceOmen`. */
  tutorialForceEnemyTarget?: string[];
  /** TUTORIAL ONLY — force every minion Discover to this tribe (Learn Ascent: `beast`). The course teaches one
   *  tribe end to end so a first-time player can actually SEE the synergies, and a Triple Reward that offered a
   *  random off-tribe Tier-4 minion undid that in one pick (owner ask 2026-08-21). Applied at `openDiscover`,
   *  the single point every Discover materializes, so no source can route around it. */
  tutorialDiscoverTribe?: Tribe;
  /** Gambler (Dice): the face most recently rolled, and the wave it was rolled on. Display-only — the panel
   *  keeps showing the number for the REST OF THAT TURN (owner ruling 2026-08-16) instead of snapping back the
   *  moment the tumble settles. A wave comparison expires it, so nothing has to clear it. */
  heroDiceRoll?: number;
  heroDiceRollWave?: number;
  /** Bram (Investment): Gold banked toward the Gilded payout. Resets to 0 the moment it reaches 5. */
  bramInvested?: number;
  /** Croupier Ayse (Lucky Seat): the suit QUEUED UP — which of the four rewards the next payout will be. Chosen
   *  at run start and re-rolled after every payout, never landing on the same suit twice in a row (owner spec
   *  2026-08-16). Public rather than rolled-at-payout precisely because the hero-power BUTTON shows the suit's
   *  art, so the player can see what they are working toward. */
  ciaSuit?: CiaSuit;
  /** Fi / Coran / Runesmith / Guardian: the quest or rune THEIR power granted, once chosen. The power button
   *  wears its art from then on (owner ask 2026-08-17) — the grant IS the power, so it takes the power's slot
   *  rather than sitting in one of the three quest/rune slots. `kind` picks the art index to look it up in. */
  heroGrantArt?: { kind: 'rune' | 'quest'; id: string };
  /** The run state the hero-power RUNE (`heroGrantArt.kind === 'rune'`) switched on when it was applied — its
   *  footprint, recorded once at the forge pick so a later power swap can switch exactly that off again
   *  (owner ruling 2026-10-26, R-HERO-GRANT-RELEASE-01; see `heroGrant.ts`). Absent for every other run. */
  heroGrantRune?: HeroGrantRuneFootprint;
  /** Juggler (Baldgecoin): minions bought toward the next Gold Pouch. Wraps at 3 rather than accumulating. */
  jugglerBuys?: number;
  /** Magician (Magic Hat, Duos only; R-DUOS-MAGICIAN-01): Shop buys toward the hat, 0..3. Carries across turns and
   *  stops at 3; the buy that fills the hat fires it and puts it back to 0. Read through `magicHatView` (magicHat.ts). */
  magicHatBuys?: number;
  /** Magician: the cards in the hat, each AS IT WAS BOUGHT (a clone taken at the buy; a Starform buy leaves none). The
   *  fired hat copies one at random to the teammate and empties this. Carries across turns with `magicHatBuys`. */
  magicHatCards?: BoardCard[];
  /** Magician: copies the hat sent on turn `magicHatSentWave` (at most 2 a turn). A stamp from an earlier turn reads
   *  0, so nothing has to reset at the turn flip. */
  magicHatSent?: number;
  magicHatSentWave?: number;
  /** Cindy (Golden Gratitude, Duos only; R-DUOS-CINDY-01): absent = not used yet; `armed` = pressed, waiting for the
   *  teammate's next minion buy (their run holds `duos.gratitude`); `paid` = the Gilded copy came. `cindyGratitudeCard`
   *  is the card id that came (the spent text names it). Read through `gratitudeView` (goldenGratitude.ts). */
  cindyGratitude?: 'armed' | 'paid';
  cindyGratitudeCard?: string;
  /** CINDY × ANCIENT OF BONDS (R-ANCCINDY-06): the link ids this run's cards held at the last action boundary
   *  (`duosLinkSync`), so a twin that LEFT the run (sold, destroyed, passed away) is noticed and the link ended on both
   *  runs (`linkEnd`). Absent when the run holds no link. */
  duosLinkIds?: string[];
  /** …and the ids whose link ENDED (either twin left its run): a card still carrying one drops it, so it never re-links. */
  duosLinkEnded?: string[];
  /** Flash: which end of next combat's kills he is claiming — armed in the shop, spent at settle. Absent when
   *  nothing is armed. Cleared on payout, so it never carries into a second fight. */
  flashPick?: 'first' | 'last';
  /** Cassen: the commission currently in flight, or absent when none is. Only ONE can be active at a time —
   *  the power is unusable while it runs, and the button wears that commission's art until it matures. */
  commission?: Commission;
  /** Cassen: the commission STARTED last (the second slot's, under Ancient of Time, when it was the later one). The
   *  owner's 2026-11-16 rework: "cassen cannot repeat the same commission in a row", so `commissionOffer` never offers
   *  it (a Castle and a Zeppelin count as the same job). */
  lastCommission?: CommissionKind;
  /** The hero whose power this run WIELDS in place of its own. Two writers, one field:
   *  · MIMIC re-picks it every turn (the turn-start power Discover);
   *  · POWER SHIFTER (T5 spell) sets it permanently, for ANY hero — which is why this is no longer named
   *    `mimicPowerId` (renamed 2026-08-22; `activePowers` still reads the old key so a run saved between
   *    the two same-day merges keeps its disguise).
   *  Read only through `activePowers`/`hasPower` — a behaviour site comparing `getHero(heroId).power.kind`
   *  directly is blind to it. */
  adoptedPowerId?: string;
  /** @deprecated the pre-rename name for `adoptedPowerId`. Read-only legacy heal; never written. */
  mimicPowerId?: string;
  /** VOID: the two heroes whose powers the run wields from turn 4 on (the turn-4 double Discover). Slot 0 is
   *  the main power button; slot 1 renders as the second button beside the hero. */
  voidPowerIds?: string[];
  /** A hero-power Discover is OPEN: hero ids whose powers are offered, and which pick this is. Modal — the
   *  reducer blocks every action but `pickPower` while set (same contract as `questOffer`). `void1` chains
   *  into a `void2` offer on pick; `mimic` re-opens every turn. */
  powerOffer?: { heroIds: string[]; slot: 'mimic' | 'void1' | 'void2' | 'shifter' | 'rossler' };
  /** ROSSLER (owner 2026-12-03, R-HERO-ROSSLER-01): the face of "The Light" picked at the Start of
   *  turn 4, kept for the rest of the run. Absent until the pick. His turn-4 Choose One rides `powerOffer` (slot
   *  `rossler`), whose `heroIds` are then FACE ids (`rossler-handsome` …, see `rossler.ts`), not hero ids. */
  rosslerFace?: RosslerFace;
  /** Hero ids whose ADOPTION reward has already been paid this run (`seedAdoptedPower`). Mimic re-picks every
   *  turn, and without this ledger re-adopting Brackus farmed a Tier-7 Discover per turn — the start-of-game
   *  reward is a once-per-run gift, not a faucet. */
  seededPowers?: string[];
  /** PER-POWER spend state (owner 2026-10-20, R-HERO-POWER-FRESH-01: "it should reset from finding a new hero
   *  power"). The live slot fields (`heroPowerSpent` / `heroPowerUses` and their slot-1 siblings) describe the power
   *  in that slot RIGHT NOW; when a power leaves a slot its latch is filed here under its hero id, and the power that
   *  arrives loads ITS OWN latch (fresh when absent). So a new power always arrives ready, and a power you already
   *  spent stays spent if you find it again (a Mimic cannot farm a fresh Masterwork every turn). Written only by
   *  `swapPowerLatch` (heroes.ts). */
  powerLatches?: Record<string, PowerLatch>;
  /** A power Discover WAITING behind another start-of-turn modal (quest offer / forge) — opened by
   *  `openNextStartOfTurnModal` when the queue drains, mirroring `pendingBasicForge`. */
  pendingPowerOffer?: { slot: 'mimic' | 'void1' | 'rossler' };  // 'shifter' is cast-driven, never queued at turn start
  /** The SECOND wielded power's per-turn charge (Void slot 1) — `heroReady`'s sibling, re-armed beside it on
   *  every wave advance. Slot 0 keeps the original fields so every existing power is untouched. */
  /**
   * ── EQUIPMENT (owner handoff 2026-08-28) ──────────────────────────────────────────────────────────────
   *
   * AUTHORITATIVE game state, never UI state: replays, reconnects, bots and Doc Bot all read it. It rides in
   * RunState precisely so replay v2 captures it for free — the frame model is inclusion-by-omission, so a new
   * RunState field is persisted with no capture code (see `SHOP_VIEW_EXCLUDED_KEYS`).
   *
   * Rebuilt from the board at every Start of Turn (see `rebuildEquipment`). Within a turn it OUTLIVES its
   * source: selling the Equip minion does not revoke the Equipment until the turn ends.
   */
  equipment?: PlayerEquipmentState;
  /** ADDITIONAL Equipment triggers, stacking additively (handoff). Snapshot at activation, never re-read
   *  while the repeats resolve — a repeat must not reproduce the modifier that created it. No content grants
   *  this yet; it exists so "your Equipment triggers an additional time" is card DATA when it arrives. */
  equipmentExtraTriggers?: number;
  /**
   * ── Set 3 batch 2 (2026-09-16) — tranche B rune state (Starform / Equipment / Undead runes) ────────────
   * Arming fields are set by the reward cases in `applyQuestRewardInner`; the `…UsedThisTurn` / `…ThisTurn`
   * latches reset in the turn advance beside the other per-turn rune latches.
   */
  /** Rune of First Light: every created Starform starts +8/+8 (× copies); Start of Turn seeds one when none. */
  runeFirstLight?: boolean;
  /** Rune of Accretion: the Starform's Shop consumes land ×(1 + copies) (`starformConsumeTimes`). */
  runeAccretion?: boolean;
  /** Rune of Eventide: the first Starform Consume / Collapse each turn → spell power +1/+1 (owner 2026-09-18: the
   *  2 random spells are gone). */
  runeEventide?: boolean;
  eventideUsedThisTurn?: boolean;
  /** Rune of Efficient Tooling: Gold off the FIRST Equipment activation each turn (accumulates per copy). */
  runeEfficientTooling?: number;
  /** Rune of Quick Release: armed by selling an Equip minion; the next activation this turn of any OTHER Equipment
   *  costs 0. `excludeEquipmentId` is the sold minion's own Equipment (owner 2026-09-18: "doesn't discount its own
   *  Equipment") — activating THAT one neither uses nor spends the arm. A later sale re-arms with its own id. */
  runeQuickRelease?: boolean;
  quickReleaseArmed?: { excludeEquipmentId: string };
  /** Rune of Resonant Arms: a run-wide meter over Equipment TRIGGERS; pays +attack/+health every `per`. */
  runeResonantArms?: { per: number; attack: number; health: number; tick: number };
  /** Rune of Last Rites: the first Undead destroyed in the Shop each turn returns a plain copy to hand. */
  runeLastRites?: boolean;
  lastRitesUsedThisTurn?: boolean;
  /** Rune of the Crowded Crypt (shop half): an overflowed shop summon buffs your minions `times` times. */
  runeCrowdedCrypt?: { attack: number; health: number; times: number };
  /** Rune of the Open Constellation: the first Starform Consume each turn re-creates a token with its stats. */
  runeOpenConstellation?: boolean;
  openConstellationUsedThisTurn?: boolean;
  /** Rune of the Supernova: a Collapse hits every friendly Celestial instead of two. */
  runeSupernova?: boolean;
  /** Rune of Stolen Constellations: every minion the Starform Consumes hands a plain copy to hand. */
  runeStolenConstellations?: boolean;
  /** Rune of Spellweaving: how many stat-granting Shop spells per turn also feed the Starform (3 × copies). */
  runeSpellweaving?: number;
  spellweavingCastsThisTurn?: number;
  /** Rune of Overcharge: how many activations per turn are free + charge-less (1 × copies). */
  runeOvercharge?: number;
  /** Rune of Dismantling: EVERY Equip minion sold fires its Equipment free before leaving (no per-turn cap —
   *  owner 2026-09-18). */
  runeDismantling?: boolean;
  /** Rune of Counterrotation: distinct Equipment activated this turn → at `runeCounterrotation` they re-fire. */
  runeCounterrotation?: number;
  counterrotationIds?: string[];
  /** Rune of Empty Hands: the pending Discover's pick joins `equipmentFreeCards` (its Equipment costs 0 by CARD) and
   *  `equipmentAmplifiedCards` (its Equipment is PERMANENTLY Amplified — every activation triggers twice, no stack
   *  spent; owner 2026-09-18). Both are by card id, so a sold-and-rebought copy keeps them. */
  runeEmptyHands?: boolean;
  discoverEquipFree?: boolean;
  equipmentFreeCards?: string[];
  equipmentAmplifiedCards?: string[];
  /** Rune of the Last Tool: the graft's Echo banks an Equipment id for NEXT turn; the turn advance promotes it. */
  runeLastTool?: boolean;
  equipmentFreeNextTurn?: string[];
  equipmentFreeThisTurn?: string[];
  /** Rune of the Endless March: every friendly Undead carries the "when this Rises, summon a Spear Warden" graft. */
  runeEndlessMarch?: boolean;
  // ── Set 3 rune batch 3 (owner 2026-09-25) ──
  /** Rune of Gemmed Decisions: after you play a Choose One card, get a Ruby (per copy held). */
  runeGemmedDecisions?: boolean;
  /** Rune of the Red Storm: every Veinstorm cast also casts a Ruby on 2 random friendly Kobolds (per copy held). */
  runeRedStorm?: boolean;
  /** Rune of Choices: a Choose-Both charge per copy held is armed at every turn setup. */
  runeChoices?: boolean;
  /** Rune of Storming Veins: a Veinstorm cast FROM HAND casts this many additional times (2 per copy held). */
  runeStormingVeins?: number;
  /** Rune of Sold Choices: selling a board Choose One minion repeats the option it chose when played. */
  runeSoldChoices?: boolean;
  /** Rune of Combatative Rubies' running meter: friendly attacks since the last payout (0-2), across fights. */
  runeCombatativeTick?: number;
  /** Rune of Body Counting's running meter: friendly deaths since the last payout (0-5), across fights and Shop. */
  runeBodyCountTick?: number;
  // ── Set 3 Dragon runes, Basic (owner 2026-10-21; packages/sim/src/dragonRunesBasic.ts) ──
  /** Rune of Borrowed Flame: the per-copy value the NEXT Whisper cast on a Dragon gives (absent = the printed 1). */
  runeBorrowedFlame?: number;
  /** Rune of Spell Tempering's running meter: Whispers cast since the last payout (0-3), across turns, Shop and combat. */
  runeSpellTemperingTick?: number;
  /** Rune of Sequencing (Set 2 Epic Dragon rune, 2026-11-14): the different spells cast since the last payout, in cast
   *  order (0-2 ids). ONE sequence across turns, the Shop, End of Turn and combat (`advanceSequence` in core). */
  runeSequence?: string[];
  /** Wizened Gems (Set 2 + 3 Basic rune, 2026-11-23): Shop spells cast since the last payout (0-2). ONE running count
   *  across turns, the Shop, End of Turn and combat (`advanceWizenedGems` in core). */
  runeWizenedGemsTick?: number;
  /** Cascades, Kobold Basic runes (2026-11-29): Ruby CARDS cast from hand since the last payout. Sleight of
   *  Hand counts to 3 (0-2), Loose Change to 4 (0-3). Each carries across turns; Rubies are cast from hand in the Shop only. */
  runeSleightOfHandTick?: number;
  runeLooseChangeTick?: number;
  /** Rune of Clear Voices: the distinct Whisper ids cast from hand THIS turn (reset at turn setup). */
  clearVoicesIds?: string[];
  /** Rune of Clear Voices: paid this turn (its "Once per turn"; reset at turn setup). */
  clearVoicesPaid?: boolean;
  /** Rune of the Open Treasury: the turn's first spell buy has been copied (reset at turn setup). */
  openTreasuryUsed?: boolean;
  /** Rune of the Soul Furnace (Set 3 design pass, 2026-09-27): the slice of `undeadHealthBonus` that is the rune's
   *  DERIVED term (ceil(Aura Attack / 2) per copy). `syncSoulFurnace` keeps the two in step at every action
   *  boundary, so every existing reader of `undeadHealthBonus` folds the term without knowing the rune exists. */
  soulFurnaceHp?: number;
  /** Rune of the Open Grave: spent for the turn once a Shop destroy was given Rise (reset at turn setup). */
  openGraveUsedThisTurn?: boolean;
  // ── Set 3 new-concept runes, Undead (owner review 2026-11-23); engines in set3UndeadRunes.ts ──
  /** Rune of Shallow Graves: spent for the turn once the first Undead bought was given Rise (reset at turn setup). */
  shallowGravesUsedThisTurn?: boolean;
  /** Rune of Requiem: Undead Aura rises it paid on this turn in the Shop (cap SET3_UNDEAD_RUNES.requiemPerTurn; the
   *  rest of the turn's budget rides into combat as `requiemLeft`; reset at turn setup). */
  requiemUsedThisTurn?: number;
  /** Rune of Second Burial: board uids of the bodies that came back by a Shop Rise (`riseReturn`), so a later Shop death
   *  of one "already Rose". Pruned to the current board as it grows. */
  secondBurialRisen?: string[];
  /** Rune of the Gem Star: Rubies that fed the Starform this turn (cap 4, reset at turn setup). */
  gemStarThisTurn?: number;
  /** Rune of the Haunted Hand (Set 3 hybrid, 2026-11-23): hand gains that raised the Undead Aura this turn (cap 5, reset at turn setup). */
  hauntedHandThisTurn?: number;
  /** Rune of the Encore: spent for the turn once the first Reveler sale paid the hand (reset at turn setup). */
  encoreUsedThisTurn?: boolean;
  /** Rune of the Welcome Party (Set 3, 2026-11-23): this turn's first-Spirit discount has been spent. Reset at the flip. */
  welcomePartyUsedThisTurn?: boolean;
  /** Rune of the Encore: what the Reveler that is being sold RIGHT NOW paid the board (set by `revelerSell`, read and
   *  cleared by the sale's `fireOnMinionSold`). Transient within one sale. */
  lastRevelerPay?: { uid: string; attack: number; health: number };
  /** Rune of the Grave Orbit: after combat the Starform gains +a/+h per friendly Undead that Rose. */
  runeGraveOrbit?: { attack: number; health: number };
  /** Equipment activations resolved this turn (Efficient Tooling / Overcharge read "first"). */
  equipmentActivationsThisTurn?: number;
  heroReady2?: boolean;
  /** The SECOND power's once-per-game latch (`heroPowerSpent`'s sibling). */
  heroPowerSpent2?: boolean;
  /** The SECOND power's lifetime use count (`heroPowerUses`'s sibling, for maxUses powers). */
  heroPowerUses2?: number;
  /** Croupier Ayse — the ACE's tier-up half: Gold knocked off the NEXT tavern-up, banked until spent. Read
   *  through `upgradeCostOf` (never off `upgradeCost` directly) and cleared by the upgrade that uses it, so a
   *  banked discount survives rerolls and turn rollovers but is only ever spent once. */
  aceTierDiscount?: number;
  /** Croupier Ayse (Lucky Seat): Enchanted cards BOUGHT toward the prize (resets at `LUCKY_SEAT_NEED`). `enchanted` on a Shop
   *  offer is the mark itself — purely cosmetic on the card, and the only thing that feeds this counter. */
  ciaEnchantedBought?: number;
  /** Merrin (Pocket Magic, owner 2026-12-29): friendly deaths toward the next charge (0-9), across fights and Shop. */
  pocketDeaths?: number;
  /** Merrin: banked Pocket Magic charges, each one more use, kept until used. */
  pocketCharges?: number;
  /** Harlan (Buyout): the wave his price was last re-based on — the cost falls 1 per turn since. Absent = the
   *  run start, so the discount accrues from turn 1 exactly like Hunch's. */
  harlanResetWave?: number;
  /** Rascal (All In): the wave his payout was last re-based on. Same lifecycle as `harlanResetWave`. */
  rascalResetWave?: number;
  /** Sable (Soulbind): the uids bound THIS turn, and the wave the bond was forged. A stat gain on either
   *  mirrors onto the other — once, never echoing back (owner ruling 2026-08-16). Expired by wave comparison
   *  so nothing has to clear it; the combat sim reads it through `questCombatMods`. */
  sableBond?: { a: string; b: string; wave: number };
  /** Frantic Frank (Clearance): the wave on which his refresh made Shop minions cost 2 Gold. Equal to the
   *  current wave while the discount is live; a wave comparison auto-expires it next turn (no explicit clear). */
  frankClearanceTurn?: number;
  /** Pete (Contrabanana): running count of Shop refreshes — every 3rd appends a tier-above offer. */
  refreshCount?: number;
  /** Emissary Vale (United Front): set once a Fatecarver has been granted on reaching Tier 6, so it happens once. */
  valeFatecarverDone?: boolean;
  /** Quillen (Archive): the tribes of the Shop minions archived so far. Every 3rd archived minion triggers a
   *  Discover of one random minion per recorded tribe (up to tier), then this resets. */
  archivedTribes?: Tribe[];
  /** Solid Ground (spell): the first N minions summoned NEXT combat gain `solidGroundStat`. Spent by the fight. */
  solidGroundLeft?: number;
  solidGroundStat?: number;
  /** Containment Rune (spell): the first ENEMY minion summoned next combat is set to 1/1. Spent by the fight. */
  containFirstEnemySummon?: boolean;
  /** Stolen Initiative (spell): after the enemy's first attack next combat, your right-most minion strikes. */
  stolenInitiative?: boolean;
  /** Gamble (the spell): the die face just rolled + a bump seq, so the UI can play the SAME tumble the
   *  Gambler's hero power uses and hold the card back until it lands. Presentation only — the pull itself
   *  already resolved (deterministic); this just says what to show. Cleared per action like the other FX. */
  gambleRoll?: { tier: number; seq: number };
  /** The hand card Gamble just won — withheld from the hand render until the die lands, then revealed. */
  gambleWonUid?: string;
  /** Every card the last Gamble handed over (two under Rune of Gambling) — the UI withholds all of them until the die lands. */
  gambleWonUids?: string[];
  /** Hunch (Rounded Spellbook): the wave the power was last used — its 3-Gold cost drops 1 per turn since
   *  (floor 0). Absent = never used, so the countdown runs from wave 1. */
  hunchResetWave?: number;
  /** Tiff (Dragon Tamer): Dragons/spells BOUGHT since the last power use — each drops the power's 5-Gold
   *  cost by 1 (floor 0, see `dragonTamerCostOf`). Reset to 0 when the power fires; persists across turns. */
  tiffDiscount?: number;
  /** Gorr's Four Peat: the cardIds of MINIONS bought THIS turn (reset at turn setup). The 3rd buy conjures a
   *  plain copy of one of the three at random — once per turn (the array keeps growing past 3 but never re-fires). */
  gorrBuys?: string[];
  /** Fodder consumed so far this wave (reset in advanceCombat). The Abhorrent Horror reads this at
   *  Start of Combat to gain the fodder's stats. */
  fodderConsumedThisTurn?: { attack: number; health: number };
  threat: ThreatId;
  /** The 5 non-neutral tribes active this run (handoff: 5 tribes per run). */
  tribes: Tribe[];
  /** Advancing state of the shop RNG stream. */
  rngCursor: number;
  /** The shared, finite minion pool: cardId → copies remaining. The shop draws from it (a card at
   *  0 stops being offered) and sell / reroll return copies to it. Only buyable minions of the run's
   *  active tribes (+ neutral) are keyed here — tokens & spells are never pooled. */
  pool: Record<string, number>;
  /** Monotonic counter for shop/board instance uids. */
  uidSeq: number;
  /** Card ids queued to be injected into the *next* tavern refresh (Soulfeeder adds Fodder).
   *  Consumed (and possibly auto-eaten by your Demons) when the tavern next refreshes. */
  pendingTavern: string[];
  /** Fodder scheduled across the next SEVERAL tavern refreshes (Soulfeeder / Pit Supplier: "add N Fodder to the
   *  next 2 shops"). `fodderSchedule[i]` = Fodder due at the refresh `i` from now; each refresh consumes index 0
   *  (dumping it into `pendingTavern`) and shifts the rest down. */
  fodderSchedule?: number[];
  /** Persistent per-cardId stat buffs that apply to *every* copy of a card for the rest of the
   *  run, wherever it appears — tavern, hand, board, summoned, discovered (Ritualist buffs all
   *  Fodder this way). Baked in at every instantiation; the tavern display reads it live. */
  cardBuffs: Record<string, { attack: number; health: number }>;
  /** The most recent tavern-Fodder auto-consume, for the UI to replay (show the Fodder
   *  then swirl it into the eater). `attack`/`health` are the Fodder's *effective* stats (base + any
   *  Ritualist run buff) so the ghost shows what was eaten, not the 1/1 base; `gainA`/`gainH` are what the
   *  eater actually GAINED (× its consume multiplier), so the UI can float the +X/+X on it. Transient. */
  fodderEaten?: { eaterUid: string; fodderId: string; attack: number; health: number; gainA: number; gainH: number }[];
  /** Bumps each time Fodder is auto-eaten — the UI keys its swirl animation off this. */
  fodderEatenSeq: number;
  /** Set 2 (Demons) — the most recent SHOP-MINION consume. Deliberately its OWN channel rather than reusing
   *  `fodderEaten` (owner 2026-07-25): eating a tavern minion and eating Fodder are different mechanics and
   *  will get different animations, and sharing one payload meant one couldn't be restyled without the other.
   *  Same shape, so the UI can share choreography until they diverge. Transient, cleared each action. */
  /** `silent` (2026-09-14): a STARFORM CREATION's meal — the token took the victim's slot in place and the
   *  owner's `starform-create` cue covers the moment, so the UI draws NO ghost, NO pull and holds NO slot.
   *  `feast` (display only, R-FX-HYDRA-BREATH-01): the Hydraskus whose End of Turn fed this meal, so his own effect plays with it. */
  shopEaten?: { uid: string; eaterUid: string; cardId: string; attack: number; health: number; gainA: number; gainH: number; silent?: boolean; feast?: string }[];
  /** Bumps each time a Shop minion is consumed — the UI keys its own animation off this. */
  shopEatenSeq: number;
  /** Set 3 (Celestials) — the Starform's three pulls this action, for the authored `starform-pull` def (owner
   *  2026-09-12). ONE per-action channel modelled on `shopEaten`: `consumeShop` = the token ate a Shop minion
   *  (from the EATEN offer to the token — `consumeShopOffer` also records that meal on `shopEaten`, so the UI
   *  lets THAT ghost fly and only swaps the def); `consumed` = a warband minion ate the token (Corona Devotee:
   *  from the token to the body); `collapse` = Nova Herald (from the token to EACH receiving Celestial —
   *  `toUids` lists every one, the UI fires one play per target). A dismiss buy and a Demon eating the token
   *  emit NOTHING here (they keep their own cues). Appended, cleared per action by the reducer. */
  starformFx?: { kind: 'consumeShop' | 'consumed' | 'collapse' | 'created'; fromUid: string; toUids: string[] }[];
  /** Set 3 (Celestials, owner rule D 2026-09-13) — a RUN-WIDE, permanent count of EXTRA Collapse hits: every Collapse
   *  draws this many additional random friendly Celestials WITH replacement on top of its 2 unique originals. No
   *  card writes it yet (Nova Herald's +2 is read off the board at collapse time — `collapseExtraTargetsOf`); it
   *  exists for future cards. Default 0. */
  collapseExtraTargets?: number;
  /** Bumps each time a Starform pull is recorded — the UI keys the `starform-pull` play off this. */
  starformFxSeq: number;
  /** START OF TURN BEATS (owner 2026-09-26, R-SOT-BEAT-01): every Start-of-Turn effect that stamps here gets its
   *  OWN beat in the Shop, played after the return-to-shop wipe has finished (never under the curtain). One entry
   *  per firing source, in resolution order, with each recipient's gain; the UI holds those gains off the shown
   *  stats until the beat lands them. Per-action (cleared on the reducer's clone), gated by `sotBeatFxSeq`. */
  sotBeatFx?: SotBeatFx[];
  /** Monotonic gate for `sotBeatFx` — the UI plays a batch when this changes, never on payload identity. */
  sotBeatFxSeq?: number;
  /** Cumulative rune pulses made INSIDE Start-of-Turn beats (`recordSotBeat`), by rune id. Display only: the rune
   *  badges subtract it from `runeProcs` so a Start-of-Turn proc bursts on its beat (the UI releases it), not under
   *  the return curtain. Never read by the sim. */
  sotRuneProcs?: Record<string, number>;
  /** The bounce hops recorded this action (see `BounceFx`). Cleared at the top of `reduce`, like `starformFx`. */
  bounceFx?: BounceFx[];
  /** Bumps per recorded bounce hop — the UI keys the `spell-bounce` / `ruby-bounce` plays off this. Optional:
   *  a save from before the field existed restores without it (`?? 0` at every read). */
  bounceFxSeq?: number;
  /** THE LASSO CHANNEL (owner ask 2026-09-22) — every Shop minion `stealTavernMinion` took this action, in
   *  resolution order, so the UI can throw the authored `lasso` beam at each one and hold the card in the Shop
   *  until the beam lands. Modelled on `starformFx`: appended by the effect, cleared per action at the top of
   *  `reduce`, seq bumped per record so the watcher can dedupe.
   *
   *  `offer` is the WHOLE stolen `ShopCard`, not a partial snapshot, because the hold RE-RENDERS the card in
   *  its Shop slot while the beam travels — and the shop view builder needs a real offer to build a view from.
   *  It is transient and cleared per action, so it never grows the save. `index` is the offer's index in
   *  `state.shop` at the moment it was spliced out (so the hold can put it back where it was; several steals
   *  in one action must be re-inserted in REVERSE order, each index being relative to the already-shrunken
   *  row). `handUid` is the copy that landed in hand — the arrival is held back by that uid, never by a
   *  blanket flag, so anything else conjured in the same tick keeps its own cue. `origin` says where the beam
   *  launches from: `'spell'` (the drop point), `'board:<uid>'` (Rope Wrangler), `'equipment'` (Whiplass-o's
   *  slot) or `'rune'` (Rune of Lassoing's badge).
   *
   *  End of Turn reads the SAME records through `EotStepFx.steals` instead: an End-of-Turn steal commits inside
   *  `faceOmen`, after the phase has flipped, so the action-level channel would fire with the Shop gone. */
  lassoFx?: { offer: ShopCard; index: number; handUid: string; origin: string }[];
  /** Bumps once per recorded steal — the UI keys the `lasso` cascade off this. Optional: a save from before
   *  the field existed restores without it (`?? 0` at every read). */
  lassoFxSeq?: number;
  /** THE CAST-PREVIEW CHANNEL (owner ask 2026-09-23) — every spell a RUNE or a MINION cast this action, in
   *  resolution order (see `CastFx`). Presentation only; cleared per action at the top of `reduce`. */
  castFx?: CastFx[];
  /** Bumps once per recorded cast — the UI keys the cast preview off this. Optional: a save from before the
   *  field existed restores without it (`?? 0` at every read). */
  castFxSeq?: number;
  /** THE CAST-AGAIN CHANNEL (R-FX-MULTICAST-DROP-01): every EXTRA resolution of a spell cast again where it just
   *  landed, in resolution order (see `RecastFx`). Presentation only; cleared per action at the top of `reduce`.
   *  Optional and only ever written when a spell casts again, so a run with no multicast never carries it. */
  recastFx?: RecastFx[];
  /** Bumps once per recorded extra cast: the UI keys the drop off this (`?? 0` at every read). */
  recastFxSeq?: number;
  /** THE REINFORCING ALE CHANNEL (R-FX-REINFORCING-ALE-01): which hand cards each cast put there this action (see
   *  `AleRecruitFx`). Presentation only; cleared per action at the top of `reduce`, only written when one is cast. */
  aleRecruitFx?: AleRecruitFx[];
  /** Wolvie's borrowed Echo (`deathrattleBuffNextSummon`): buff the NEXT minion summoned in the shop of this
   *  tribe, then clear. One-shot; also cleared at End of Turn so it never leaks into the next shop. */
  pendingSummonBuff?: { tribe: Tribe; attack: number; health: number; source: string };
  /** Transient buff-other FX captured during the CURRENT action (cleared at the top of `reduce`). */
  recruitBuffFx: BuffFxEvent[];
  /** Monotonic bump when `recruitBuffFx` is non-empty after an action — the UI fires once per change. */
  recruitFxSeq: number;
  /** Set 2 (Dwarves) — ale-generation FX metadata: which board UNIT generated a Dwarven Ale during the
   *  CURRENT shop action (Brunni End-of-Turn, Tapkeeper on Gold spent, Doubletap Brewer Shout), so the UI can
   *  burst `ale-bubbles` from that Dwarf. Pure display (no RNG, no stats — determinism/golden unaffected);
   *  transient, cleared at the top of `reduce`, seq bumped when non-empty. Mirrors `recruitBuffFx`. The
   *  Reinforcing-Ale spell also routes through `grantRandomAle` but is NOT a unit, so it records nothing. */
  aleGranted: { sourceUid: string; count: number }[];
  /** Monotonic bump when a Dwarf generates one or more Ales in the shop — the UI keys its burst off this. */
  aleGrantSeq: number;
  /** Dragon uids Karwind just flame-buffed on the most recent Battlecry — the UI flashes flames
   *  on them (on top of the normal buff flash). Transient. */
  karwindFlash?: string[];
  /** Bumps each time Karwind flame-buffs — the UI keys its flame animation off this. */
  karwindFlashSeq: number;
  /** The uid whose `doubleChance` roll just came up (Karwind 2026-08-07) — the UI floats a crit-style "2x"
   *  above that body. Transient: a Shout trigger that does NOT crit clears it. */
  karwindCritUid?: string;
  /** Chaos hero power: bumps each time a Chaos Attachment is granted (every 5th turn), with the new token's
   *  uid — the UI flies it in from the hero portrait. Transient; absent until the first grant. */
  chaosGrantSeq?: number;
  chaosGrantUid?: string;
  /** Displacement swap FX signal (Darah's power + the Displacement spell): bumped by `swapWithTavern` with
   *  the uids of the two NEW cards (the arrival on the board, the displaced offer in the tavern) so the UI
   *  fires the circular swap-arrows effect between their positions. One-shot, like `chaosGrantSeq`. */
  swapFxSeq?: number;
  swapFxBoardUid?: string;
  swapFxShopUid?: string;
  /** Who did it, for the colour of the portals (R-FX-SWAP-PORTAL-01): Darah's own Swap, or the Displacement spell. */
  swapFxBy?: 'hero' | 'spell';
  /** Buff Gust FX signal (group buffs): bumped with the uids of every AFFECTED visible card — Fodder in
   *  the board/hand/shop when the run-wide Fodder enchant fires (Ritualist / Rune of Consumption / Bane),
   *  or the whole shop minion row on a Staff of Guel cast — so the UI sweeps the violet gust in from the
   *  affected row's flanks. One-shot, like `swapFxSeq`. */
  buffGustSeq?: number;
  buffGustUids?: string[];
  /** Fodder Infusion FX signal: bumped with the SOURCE card's uid whenever a unit queues Fodder for the
   *  tavern (Maw's End of Turn, Godfodder's pick, Soulfeeder's Shout, Korok's gold meter, Burial Imp) — the
   *  UI reaches tendrils from that unit up to the shop line, "sending" the Fodder. One-shot. */
  fodderSendSeq?: number;
  fodderSendUid?: string;
  /** Aura Wash FX signal: bumped when a run-wide TRIBE-AURA channel ROSE this action — the Undead aura
   *  (Lantern of Souls / Watcher / Forsaken Will), the Imp aura (Imp Overseer / Imp King / Imp Census),
   *  the Attachment aura (Scrap Herald), or the Beast buy-aura (Squirl Scout / Pack quests). Several of
   *  these never touch stored stats (display-fold / future-copy auras), so without this stamp the numbers
   *  would jump with zero feedback. One entry per risen channel: the tribe key (drives the wash's tribe
   *  color), the delta, and the AFFECTED visible uids (board + tavern) the UI blooms the wash over.
   *  One-shot + per-action (cleared at the top of `reduce`), like `recruitBuffFx`. */
  auraFxSeq?: number;
  auraFx?: { tribe: AuraFxTribe; attack: number; health: number; targets: string[]; /** The rune that raised it, when one did (Rune of Summoning). */ rune?: string }[];
  /** The quest shop is open (waves 4/8/12): a pending offer of quest ids to "buy" for 0 Gold. While set, the
   *  reducer blocks every non-`buyQuest` action (the tavern is locked) and the UI pauses the round timer; the
   *  bought quest moves to `activeQuests` and this clears, opening the normal shop. */
  questOffer?: string[];
  /** Hero offers waiting for the open one to close (`heroOffers.ts`). */
  heroOffers?: string[][];
  /** THE STORYTELLER: the turn 1 offer and the adventure taken (`story.ts`). */
  story?: StoryState;
  /** NEXUS: the Shard roll and Awakening bookkeeping (`nexusCore.ts`). Set = this run is Nexus's. */
  nexus?: NexusState;
  /** THE STORYTELLER × DEATH: the turn whose first Echo was a Shop one (the fight then has no first Echo left). */
  storyEchoWave?: number;
  /** Quests the player has bought this run, with live objective progress — rendered in the quest panel.
   *  Optional so pre-quest-system saves heal to `[]` rather than crashing on read. */
  activeQuests?: ActiveQuest[];
  /** Warm Embers quest: your next N Shouts (Battlecry minions you play) each trigger twice. Consumed one per
   *  played Battlecry while > 0 (folds a +1 into that play's repeat count). Absent = 0. */
  shoutDoubleCharges?: number;
  /** Quest rewards scheduled to fire again later (Trail Rations' "repeat in 2 turns"). Each recruit-turn
   *  setup ticks `turnsLeft` down; at 0 the quest's reward re-applies (without re-scheduling). Absent = none. */
  pendingQuestRewards?: { questId: string; turnsLeft: number }[];
  /** Card ids to conjure to hand at the END OF EACH TURN for the rest of the run (Feed the Alpha's recurring
   *  reward — one Feed the Alpha spell per turn). Multiple quests append; absent = none. */
  questRecurringGrants?: string[];
  /** Growing tribe grants from quests (Pack Mentality): +stepAttack/+stepHealth each time `per` of `event`
   *  accrues over the run. `progress` carries the leftover between steps. For Pack Mentality the grant is a
   *  combat-only Start of Combat buff whose level is `attack`/`health` (R-AURA-03). Absent = none. */
  questScalingAuras?: { tribe: Tribe; per: number; event: QuestObjectiveEvent; stepAttack: number; stepHealth: number; progress: number; /** Pack Mentality's current combat-only LEVEL (R-AURA-03); absent on a pre-2026-09-28 run, whose level was baked into `beastBuyAtk`. */ attack?: number; health?: number }[];
  /** Den Marker (quest): a run-wide Den-Mother aura — every Beast you play/summon gains +attack/+health, and that
   *  magnitude climbs +step/+step every `per` Beasts (`count` carries progress toward the next step). Absent = none. */
  denMarker?: { attack: number; health: number; step: number; per: number; count: number };
  /** Run-wide combat modifiers armed by completed quests (Blood Trail / Echoing Coop / Law of Teeth / The Old
   *  Hunt) — merged with the live Beast aura and threaded into `simulate()` each fight. `oldHunt` stores the
   *  per-Beast-attack aura step. Absent = none armed. */
  questFlags?: { bloodTrail?: boolean; echoingCoop?: boolean; lawOfTeeth?: boolean; oldHunt?: number; deepHunger?: boolean; contractRewrite?: boolean; doubleLeftmostAttack?: boolean; feedingLine?: boolean; umbralEnergy?: boolean; emptyGraves?: boolean; crateringMissive?: boolean; passingSpears?: boolean; assemblyLine?: number; runeWarding?: boolean; runeFury?: boolean; runeSlaying?: boolean; runeForthcoming?: boolean; runeRallying?: boolean; runeRisingGraves?: boolean; runeBroodpit?: boolean; runeSpearline?: boolean; runeAppraisal?: boolean; runeSoulTaxes?: boolean; runeFirstClaws?: boolean; runePackcraft?: boolean; runeInheritance?: boolean; runeSalvage?: boolean; runeTwilight?: boolean; runeWarden?: boolean; runeRebirth?: boolean; runeAftershocks?: boolean; runeEngraving?: boolean; runeUnderdog?: boolean; runeGemGolem?: boolean; runeChef?: boolean; runeCarrionCoin?: number; runeFiveBanners?: boolean; runeCenterline?: boolean; runeSecondLitter?: boolean; runeDragonscale?: number; runeTemperedTime?: boolean; runeSavagery?: boolean; runeCrucible?: number; runeHerald?: boolean; runeUndertow?: number | boolean; runeMirrorMarch?: boolean; runeTrophy?: boolean; avengeFirstDouble?: boolean; candlelightToll?: boolean; gemheartCharge?: boolean; burningLegion?: number; runeVanguard?: boolean; runeFinality?: number; runeHatchery?: boolean; runeLastCall?: boolean; runeCinderLedger?: number; runeProcession?: boolean; runeGemstorm?: number; runeBloodAndCoin?: number; runeWildHunt?: number; runeLivingTreasure?: boolean; runeRemains?: number; runeReinvestment?: number; runeHuntingBell?: boolean; runeBrood?: number; runeLivingEchoes?: number; runeWarChorus?: boolean; runeFoodChain?: boolean; runeAttackingGems?: number; runeOverflow?: number; runeCounterpoint?: boolean; runeMammoth?: boolean; runeWarpath?: boolean; runeEmberline?: boolean; runeAshenPayroll?: number; runeBackbeat?: boolean; runeSpareChair?: boolean; runeAncestralRoar?: boolean; runeRubyShrapnel?: boolean; runeSharedScripture?: boolean; runeMoonhowl?: boolean; runeFloodedVault?: boolean; runeBattleRefraction?: boolean; runeWrangler?: boolean; runeLivingGeode?: boolean; runeDawnclaw?: boolean; runeSylus?: boolean; oldPack?: boolean; runeJungle?: boolean; runeBurrow?: boolean; runeBeastialSwarm?: boolean; runeZoo?: boolean; runeRuins?: boolean; runeGolems?: boolean; runeEngravingGems?: boolean; runeHerdingHorn?: boolean; runeDeathtouchedApple?: boolean; runeStokedMenagerie?: boolean; runeReturningPack?: number; runeGraveRefreshment?: number; runeShiftingFacets?: boolean; runeDeepeningVein?: boolean; runeFinalGate?: boolean; runeDreamedGraves?: boolean; runeOpenHand?: boolean; runeWakingReserve?: boolean; runeEchoingKobolds?: boolean; runeRubywire?: boolean; runeCombatativeRubies?: boolean; runeBodyCounting?: boolean; runeAggressiveGolems?: boolean; runeRupturedRubies?: boolean; runeWake?: boolean; runeSecondWind?: boolean; runeSoulToll?: boolean; runeGravedigger?: boolean; runeSoulFurnace?: boolean; runeRestless?: boolean; runeOpenGrave?: boolean; runeHeraldingStar?: boolean; runeStellarEchoes?: boolean; runeScatteredLight?: boolean; runeAfterglow?: boolean; runeStarsong?: boolean; runeGuidingStar?: boolean; runeGravity?: boolean; runeMeteorStorm?: boolean; runeCallAndAnswer?: boolean; runeEncore?: boolean; runeKindredHand?: boolean; runeWhetstone?: boolean; runeAnvil?: boolean; runeSatchel?: boolean; runeGemCrypt?: boolean; runePallbearer?: boolean; runeStarTap?: boolean; runeClosingTime?: boolean; runeGrimToast?: boolean; runeGemStar?: boolean; runeKeepsakeGem?: boolean; runeHeavyHand?: boolean; runeUnity?: boolean; runeSunpony?: boolean; runeRunicPrimer?: boolean; runeClearVoices?: boolean; runeSpellFedScales?: boolean; runeBorrowedFlame?: boolean; runeSpellTempering?: boolean; runeOpenTreasury?: boolean; runeDeepBreaths?: boolean; runeDefiantWings?: boolean; runeFinalUtterance?: boolean; runeEmberInheritance?: boolean; runeWarCouncil?: boolean; runeGrowingInferno?: boolean; runeRuneboundBrood?: boolean; runeUnbrokenScales?: boolean; runeRunicTransposition?: boolean; runeLastingWords?: boolean; runeTwinTongues?: boolean; runeOpenedVault?: boolean; runeBequeathedSecrets?: boolean; runeGoleming?: boolean; runeRedStart?: boolean; runeRoseysGarden?: boolean; runeReturnCustomers?: boolean; runeHazardPay?: boolean; runeShieldWall?: boolean; runeShatterproof?: boolean; runeWarmUp?: boolean; runeGoldenHandshake?: boolean; runeLateBloomer?: boolean; runeLoyalCustomer?: boolean; runeBloodscent?: boolean; runeLastHowl?: boolean; runeTrophyHunter?: boolean; runePitchforks?: boolean; runeImpLegion?: boolean; runeCollections?: boolean; runeFlamekeeper?: boolean; runeSequencing?: boolean; runeHatchlingRoost?: boolean; runeRubyDust?: boolean; runeRoughCut?: boolean; runeTopShelf?: boolean; runeDoubleBill?: boolean; runeBulwarkLine?: boolean; runeWholesale?: boolean; runeGrudge?: boolean; runeBastion?: boolean; runeMirrorSheen?: boolean; runeBigSpender?: boolean; runeRoyalTreasury?: boolean; runeFeralReturn?: boolean; runePackTactics?: boolean; runeBloodFrenzy?: boolean; runeHellfire?: boolean; runeWildfire?: boolean; runeEldersVoice?: boolean; runeGemRain?: boolean; runeShopMadness?: boolean; runeEndOfQuarter?: boolean; runeDrunkShopkeeper?: boolean; runeGemWhispers?: boolean; runeBrewedWhispers?: boolean; runeHauntedHand?: boolean; runeShallowGraves?: boolean; runeGraveTithe?: boolean; runeDeadWeight?: boolean; runeRankAndFile?: boolean; runeBonePile?: boolean; runeSecondBurial?: boolean; runeNightWatch?: boolean; runeRequiem?: boolean; runeUndyingLegion?: boolean; runeDeepBond?: boolean; runeHighKing?: boolean; /* Set 2 runes, owner 2026-12-10 */ runeEarthquaking?: boolean; runeWalkThePlank?: boolean; runeGoodBoy?: boolean; runeMamaDrake?: boolean; runeSharpenedMugs?: boolean; runeSymphony?: boolean; runeUninvitedGuests?: boolean; runeDoubleTap?: boolean; runeWizenedGems?: boolean; runeLastDance?: boolean; runeWelcomeParty?: boolean; runeBonfire?: boolean; runeKindredRally?: boolean; runeDeepSlumber?: boolean; /* Cascades, Dwarves + Kobolds */ runeSharpened?: boolean; runePawnTicket?: boolean; runeSleightOfHand?: boolean; runeLooseChange?: boolean; runeGriffsNest?: boolean; /** Cascades */ runeToolBelt?: boolean; runeBountyBoard?: boolean; /* Season 1 runes (set 6, 2026-12-21) */ runeInsatiability?: boolean; runeGrevlinInc?: boolean; runeDiscoverability?: boolean; runeAggressive?: boolean; runeHornedUp?: boolean; runeArmoredHide?: boolean; runeFated?: boolean; runeSmartRefreshes?: boolean };
  // ── Runeforge ──
  /** A Runeforge is open: a pending offer of rune ids to buy for their Gold cost. Like `questOffer`, while set
   *  the reducer blocks every non-`buyRune`/`skipRuneforge`/`rerollRuneforge` action and the UI pauses the
   *  timer; buying (or skipping) clears it. Every hero visits a Basic forge on turn 6 and an Epic forge on
   *  turn 9; Runesmith adds a Basic forge on turn 5, Guardian an Epic forge on turn 8, and runes can book more
   *  (see `epicForgeWave` / `pendingEpicRuneforge`). */
  runeforgeOffer?: string[];
  /** The forge's re-roll has been used this visit — the offer can't be re-rolled again. (The re-roll is FREE
   *  and once per GAME: `runeforgeRerollUsed`.) */
  runeforgeRerolled?: boolean;
  /** Per-slot Gold discounts aligned with `runeforgeOffer` — the PIVOT discount (a seeded chance on offered
   *  runes that do NOT follow the board, easing a direction change; owner ask 2026-07-31). Cleared with the
   *  offer; recomputed on a re-roll. */
  runeforgeDiscounts?: (number | undefined)[];
  /** The open forge is the EPIC Runeforge (drawn from `EPIC_RUNES`, opened by a quest — not the Runesmith's
   *  hero-power forge). Drives the reroll pool, the "Epic" UI label, and skips consuming the hero-power charge. */
  runeforgeEpic?: boolean;
  /** How many Epic Runeforges are waiting to open — a COUNT, not a flag (owner 2026-09-22: a Guardian holding
   *  Rune of the Epic Forge books TWO on turn 8, opened one after the other). The start-of-turn sequencer
   *  (`openNextStartOfTurnModal`) opens one per pass and decrements; buying or skipping the open forge drains
   *  the next. Armed either at the start of a turn (the universal turn 9, a booked `epicForgeWave`, a tutorial
   *  script) or MID-turn by a rune (Rune of the Ornate Clock) / a quest, in which case `pendingForgeDeferred`
   *  holds it until the next turn's start. Saves written before 2026-09-22 carry a boolean here; read it
   *  through `pendingEpicForges()` in the reducer, which coerces `true` to 1. */
  pendingEpicRuneforge?: number;
  /** A forge armed MID-TURN (Epic, by a quest) is deferred until the next turn's start — `advanceCombat` clears
   *  this, and until then `openNextStartOfTurnModal`'s mid-turn drains skip it (owner bug 2026-07-13). */
  pendingForgeDeferred?: boolean;
  /** The Runeforge quest armed a BASIC Runeforge visit for next turn (any hero), granting `gold` that turn.
   *  `deferred` mirrors `pendingForgeDeferred` for the basic forge (armed mid-turn → wait for next turn's start). */
  pendingBasicForge?: { gold?: number; deferred?: boolean };
  /** The wave an Epic Runeforge is BOOKED for: Guardian's turn 8 (written at run creation / on adopting the
   *  power) and Rune of the Epic Forge's turn 8. When the run reaches it, `epicForgeCount` forges become
   *  pending and both fields clear. The StatusBar counts down to it for Guardian. */
  epicForgeWave?: number;
  /** How many Epic Runeforges are booked for `epicForgeWave` (absent = 1). A second booking for the same turn
   *  (Guardian + Rune of the Epic Forge, owner 2026-09-22: "just book 2 runeforges") counts up here instead of
   *  sliding to the turn after purchase, so both open on turn 8. Cleared with `epicForgeWave`. */
  epicForgeCount?: number;
  /** One of the forges in `epicForgeWave` is Runeguard's own power visit (Guardian's createRun booking, or an
   *  adopter's). When it comes due and Runeguard is no longer held, that one visit is dropped (owner ruling
   *  2026-11-01, R-HERO-POWER-REPLACED-02). Cleared (false) when the booking is consumed; absent on older saves. */
  heroEpicForgeBooked?: boolean;
  /** The Epic Runeforges that have already opened THIS wave — one entry per forge, each the offer it showed —
   *  so a second forge on the same turn draws from its own seeded stream (turn + index) and avoids the runes
   *  the first one showed. Self-keyed by `wave` so a stale entry from an earlier turn is ignored. Persisted, so
   *  a save mid-way through the first forge restores the second one's stream. */
  epicForgesOpened?: { wave: number; offers: string[][] };
  /** The open forge is quest-/rune-scheduled (not the Runesmith hero power) — buying/skipping spends no charge. */
  runeforgeNoCharge?: boolean;
  /**
   * Rune of the Merchant's Chorus: a shop buff scoped to THIS TURN. Deliberately separate from
   * `tavernBuyBonus` (which is permanent and every future roll inherits): this one accumulates across every
   * shop you roll within the turn, then is wiped at the rollover, so a Shout-heavy turn spikes the row without
   * compounding forever. Cleared alongside the other per-turn tallies in `reducer.ts`.
   */
  tavernBuyBonusTurn?: { atk: number; hp: number };
  // ── 2026-08-19 owner rune batch ────────────────────────────────────────────────────────────────────────
  /** Rune of Basic/Epic <tribe>: each armed entry conjures `count` random minions of `tribe` at turn setup.
   *  An ARRAY so holding several tribe runes stacks rather than the last one winning. */
  runeTribeDrip?: { tribe: Tribe; count: number }[];
  /** Rune of Hoardflame / Dragon Breath: these spell ids each cast one extra time (card-scoped multicast,
   *  read by `spellCasts` — which is also what the UI's ×N badge previews). */
  runeSpellDouble?: string[];
  /** Rune of the Glider: whenever you play a card, give a Dragon +atk/+hp. */
  runeGlider?: { attack: number; health: number };
  /** Rune of the Pendant: at each turn setup, gild a random friendly minion of this tier or below. */
  runePendant?: number;
  /** Rune of the War Drum: how many EXTRA times the turn's one charged Shout triggers. */
  runeWarDrum?: number;
  /** Rune of the War Drum: spent for the turn once the charge has been used (drives the 1/0 charge readout). */
  runeWarDrumUsedThisTurn?: boolean;
  /** Rune of the Baller: `step` is the per-sale climb; `sales` is how many minions have been sold since it was
   *  taken, which decides both the magnitude (step x sales) and which stat it lands on (odd = Attack). */
  runeBaller?: { step: number; sales: number };
  /** Rune of the Embers: every refresh doubles the right-most Shop minion's Health. */
  runeEmbers?: boolean;
  /** Rune of the Embers, PER-ACTION scratch (owner 2026-10-18: "this rune should happen after all buffs are
   *  applied"). Each refresh this action pins the uid of the right-most Shop minion it doubles; the doubling itself
   *  is the LATE (post-buff) phase `resolveRefreshMultipliers`, run once at the `reduce` action boundary after every
   *  other effect of the action has landed, then cleared. Never survives an action. */
  embersPending?: string[];
  /** Rune of Refreshments: playing a Demon banks a free Shop refresh. */
  runeRefreshments?: boolean;
  /** Summoning Bulwark: minions-summoned-gain-Taunt banked for the NEXT combat. Cleared at the turn rollover. */
  summonTauntsNextCombat?: number;
  /** Rune of the Wishbone: the Hero Power triggers twice (gated to `DOUBLEABLE_POWERS`). */
  runeWishbone?: boolean;
  /** Rune of Rising Echoes: keywords the NEXT Discover pick arrives carrying (consumed with the pick). */
  discoverKeywords?: Keyword[];
  /** Rune of the Chipper Sticker: playing a Demon makes another friendly Demon eat a Shop minion. */
  runeChipperSticker?: boolean;
  // ── 2026-08-20 owner rune batch ──────────────────────────────────────────────────────────────────────
  /** Cadenced twin of `questRecurringGrants` — a card handed over every `everyTurns` turn setups instead of
   *  every one (Clockwork Promotion / the Muckbroker / Rare Goods). `tick` counts turn setups since the last
   *  payout; `sourceId` lets the badge show its x/N countdown. A LIST, so several can be held at once. */
  runeCadenceGrants?: { cardId: string; everyTurns: number; tick: number; sourceId?: string }[];
  /** Rune of Living Magic (`uses: 1`) / Perfect Recall (`uses: 2`): after you cast a Shop spell, a copy lands
   *  in hand — `uses` times per turn. ONE budget for both runes: holding both raises the ceiling rather than
   *  the two firing independently, exactly like the Mage-Pup teach cap. `used` resets at the rollover. */
  runeSpellEcho?: { uses: number; used: number };
  /** Rune of Draconic Curiosity: taking a Dragon from a Discover hands over a random Shop spell. */
  runeDraconicCuriosity?: boolean;
  /** Rune of the Seasoned Ledger: every minion played gains +attack/+health, improving by the same after every
   *  `per` minions. `played` is the running count — the badge prints both the live grant and the countdown. */
  runeSeasonedLedger?: { attack: number; health: number; per: number; played: number };
  /** Rune of Echoed Arrival: every `per`-th ECHO minion played triggers its Echo. `tick` is the live count. */
  runeEchoedArrival?: { per: number; tick: number; /** Season 1: only the turn's first Echo minion (`tick` = Echo minions played this turn). */ firstEachTurn?: boolean };
  /** SEASON 1 (set 6): the shipped combat flags held under their Season 1 rule (`season1: true` on the reward). */
  season1Runes?: Record<string, boolean>;
  /** Season 1 Smart Refreshes: Refreshes since the last helpful one, and what that one did (helpfulRefresh.ts). */
  helpfulRefresh?: HelpfulRefreshState;
  /** Season 1 Golden Handshake: how many times it has improved this game (Shop and combat Gilds alike). */
  season1HandshakeImproves?: number;
  /** Season 1 Trade-In: the turn's Nth sale makes the next card free (absent = the shipped rule). */
  runeTradeInSells?: number;
  /** Season 1 Trade-In: how many of the `nextCardFree` charges are its own (which badge the free buy credits). */
  tradeInFree?: number;
  /** Rune of Shared Spoils: a stat gain on the left-most Dwarf is mirrored onto the right-most Dwarf. */
  runeSharedSpoils?: boolean;
  /** Rune of Heavy Payroll: a Dwarf arriving in hand pays your left-most minion. */
  runeHeavyPayroll?: { attack: number; health: number };
  /** Rune of Shifting Facets: how many turn setups have passed since it was taken. Even = Health (the printed
   *  starting axis), odd = Attack — so the axis in force is derived, never separately stored. */
  runeShiftingFacetsTick?: number;
  /** Rune of Might: every Shop spell you cast also casts Might of Aeon. */
  runeMight?: boolean;
  /** Re-entry latch for the above — the triggered cast must not re-trigger the hook that cast it. */
  runeMightCasting?: boolean;
  /** Rune of Kindling: each spell you cast gives your left- and right-most minions +4/+6. */
  runeKindling?: boolean;
  /** Rune of Scales: each spell you cast gives your Dragons +1/+1 (board + hand). */
  runeScales?: boolean;
  runeLongShift?: boolean;
  /** Rune of Resonance (owner Ruby batch 2026-09-24): Start of Turn, get a random Ruby (one per copy held). */
  runeRubyDrip?: boolean;
  /** RUNE OF HAPPY BIRTHDAY: a random Gift on purchase, then another every `giftBirthdayEvery` turns (3 since the
   *  owner's 2026-10-10 balance; absent = the old 2). `giftBirthdayTick` counts the waves between payouts. */
  runeHappyBirthday?: boolean;
  giftBirthdayTick?: number;
  giftBirthdayEvery?: number;
  /** RUNE OF MERRY CHRISTMAS (epic): Discover a Gift on purchase, then again every `giftChristmasEvery` turns (2 since
   *  the owner's 2026-10-10 balance; absent = every turn, the old rhythm). `giftChristmasTick` counts the waves between
   *  Discovers, Happy Birthday's pattern. */
  runeMerryChristmas?: boolean;
  giftChristmasTick?: number;
  giftChristmasEvery?: number;
  /** Rune of Bartering: your Shout (Battlecry) minions sell for 2 Gold. */
  runeBartering?: boolean;
  /** Rune of Twin Gilding: you only need 2 copies of a card to Gild (triple) it. */
  runeTwinGilding?: boolean;
  /** Rune of the Den Mother: your Den Mother also buffs herself when she buffs another Beast. */
  runeDenMother?: boolean;
  /** Rune of the Display Case: your Market Tormentors also enchant the LEFT-most Shop slot. */
  runeDisplayCase?: boolean;
  /** Rune of Blart: your Bob Blarts gain BOTH the left and right-most Shop minions' stats at End of Turn. */
  runeBlart?: boolean;
  /** Rune of the Vaultkeeper: your Vaultkeepers also give their per-Dragon grant to an adjacent minion. */
  runeVaultkeeper?: boolean;
  // ── Aug-11 economy runes ──
  runeSellersMarket?: boolean;   // sell → board +4/+3
  /** Seller's Market's grant per Sell when its rune prints one (the Season 1 fork, +4/+4). Absent: the shipped +6/+8. */
  runeSellersMarketStats?: { attack: number; health: number };
  /** Display Case (Season 1 fork): your Contract Butchers' Shout also buffs your minions by what it gives the Shop. */
  runeButcherBoard?: boolean;
  runeFreshPages?: boolean;      // Discover a Shop spell, repeated every Start of Turn
  runeStrangeCaravanEot?: boolean; // Season 1: the same grant at End of Turn
  runeStrangeCaravan?: boolean;  // Start of Turn: a random minion from an uncontrolled type
  runeWindowShopping?: boolean;  // first 3 Refreshes each turn are free
  runeOpenEnrollment?: boolean;  // after a Refresh, offer an extra dominant-type minion
  runeShopkeep?: boolean;        // upgrade cost −3, repeated each End of Turn
  runeTradeIn?: boolean;         // first sale each turn → next minion of that type costs 1 less
  runeRestocking?: boolean;      // first buy each turn refills its slot with a same-Tier 2-Gold minion
  runeCollector?: boolean;       // balance 9/23: every 3rd minion bought in a turn → a random copy of one of those three
  runeBargainBin?: boolean;      // first Refresh each turn fills the Shop with 1-Gold minions that sell for 0
  /** Window Shopping: refreshes used this turn (the first 3 are free). Reset each turn. */
  windowShopRolls?: number;
  /** Restocking / Bargain Bin / Collector once-per-turn latches (reset each turn). Restocking's counts USES
   *  (a duplicate widens its window to one restock per copy — owner 2026-08-27); `true` = 1 in older saves. */
  restockUsedThisTurn?: number | boolean;
  bargainBinUsedThisTurn?: number | boolean; // counts uses since 2026-08-27 (duplicate widens the window); `true` = 1 in older saves
  /** Trade-In: the tribe of your first sale this turn — arms a 1-Gold discount on the next minion of that type. */
  tradeInTribe?: Tribe;
  /** Rune of the Collector (balance 9/23 rework): the card ids of the MINIONS bought this turn, in order. Every
   *  third buy hands over a random copy of one of the three that filled the meter; the badge prints
   *  `(n mod 3)/3`. Reset each turn — "in one turn" is the whole rule. */
  collectorBoughtThisTurn?: string[];
  /** Rune ids bought this run — shown as permanent run-buff badges (above the hero panel). */
  ownedRunes?: string[];
  /** RUNE DUPLICATE STACKING (owner rulings 2026-08-27): how many times each rune's reward has APPLIED this
   *  run — ticked once per application (buy, Rune of Duplication's copy, a granted rune). Consumers read
   *  `runeStacksOf` (min 1) to scale their output, so a single copy — and every legacy save from before the
   *  counter — behaves byte-identically. Sweetener-only duplicates (see `runeDup.ts`) never tick this: their
   *  duplicate pays Gold + a refresh instead of re-applying the reward. */
  runeStacks?: Record<string, number>;
  /** HENCHMAN decay (owner spec 2026-08-03): Gold knocked off the hero's henchman cost so far — +3 per round
   *  WON, +2 per round lost, accrued at combat settle. Effective price = `henchmanCostOf` (floored at 0).
   *  Absent = 0. Lives on the run, not the card, so the printed def stays pure data. */
  henchmanDiscount?: number;
  /** The henchman is once per run — set by `buyHenchman`, read by the UI to retire the recruit button. */
  henchmanBought?: boolean;
  /** CELESTIAL HUD sparks (transient UI-fx channel, same pattern as `karwindFlash`): bumped when a play
   *  lands on a side or an aligned effect fires, so the alignment strip can flash that side. `sides` is
   *  which halves spark this beat (eclipse = both). Presentation-only — never read by rules. */
  alignSpark?: { seq: number; sides: ('dawn' | 'dusk')[] };
  /** Rune of Spellslinging: every `spellDripPer` Gold spent, get a random spell. `spellDripTick` carries the
   *  sub-`per` Gold remainder. Absent = not owned. */
  spellDripPer?: number;
  spellDripTick?: number;
  /** Rune of Structure: each Attachment (Magnetic) you PLAY from hand also gives a random spell. */
  runeStructure?: boolean;
  /** Rune of Consumption: every Fodder Consumed bumps the run-wide Fodder aura by this much. Absent = not owned. */
  runeConsume?: { attack: number; health: number };
  /** Rune of Pillaging: your Gold Pouches (the Gold Pouch spell) are worth this many Gold. Absent = default 1. */
  goldPouchValue?: number;
  /** Rune of Summoning: each spell cast improves your Imps +1/+1 (run-wide, via the Imp enchant). */
  runeSummoning?: boolean;
  /** Rune of Empowerment (Epic): your hero power's effect triggers twice. Threaded as a `reps` multiplier into
   *  the value/generate powers (scalingGold / gainMaxMana / fortify / dynamiteDig). */
  runeEmpowerment?: boolean;
  /** Rune of Scale (Epic): every Gold-spend gives `count` random board minions +attack/+health. */
  runeScale?: { count: number; attack: number; health: number; per?: number; tick?: number };
  /** Reward KIND → the rune id that installed it, recorded at purchase. This is what lets a trigger site deep
   *  in the reducer stamp `runeProcs` with a one-line `procRune(s, 'runeBrew')` instead of re-deriving which
   *  rune owns the flag it just read — the flags are booleans scattered across `RunState` and none of them
   *  remembers where it came from. One entry per kind is enough: a kind is installed by exactly one rune. */
  runeIdByKind?: Record<string, string>;
  /** Cumulative payout count per rune id — "how many times has this rune's effect actually fired". Purely a
   *  display signal (the badge burst + bounce read it); the sim never branches on it. Cumulative rather than
   *  a one-shot flag so the UI can edge-detect without a seq, and so a payout that pays TWICE in one action
   *  (Bulk Order banking 10 Gold at 5-per) still reads as two fires. */
  runeProcs?: Record<string, number>;
  /** Rune of Lasting Cadence (Epic) — End of Turn: trigger ALL your Rally effects, one beat per rally
   *  (`runeLastingCadenceBeats` / `fireShopRally`). Was a Start-of-Combat combat flag until the Effect Arena's
   *  Rally family made a shop dispatch possible. */
  runeLastingCadence?: boolean;
  /** Rune of Combat Prowess (Epic) — your Start of Combat effects ALSO trigger at End of Turn, one beat per
   *  (body x effect) (`runeCombatProwessBeats` / `fireShopStartOfCombat`) — the second cross-phase dispatcher
   *  rune, built on the Lasting Cadence pattern. */
  runeCombatProwess?: boolean;
  /** Rune of Copies (Epic): copy a random board minion to hand at the start of every turn. */
  runeCopies?: boolean;
  /** Rune of Tempering: the FIRST Attachment (Magnetic) you play each turn also gives that minion Ward. */
  runeTempering?: boolean;
  /** Rune of Replication (Epic): the FIRST Attachment you play each turn also welds a copy onto your leftmost Mech. */
  runeReplication?: boolean;
  /** Rune of Refrain: after you play your THIRD Shout (Battlecry) minion each turn, the first Shout minion you
   *  played that turn returns to your hand (the actual instance, buffs intact). */
  runeRefrain?: boolean;
  /** Rune of the Coffers: End of Turn, max Gold +1. */
  runeCoffers?: boolean;
  /** Rune of the Coffers: the max Gold it has granted so far (its live badge). The grant itself sits in `maxGoldBonus`. */
  runeCoffersGold?: number;
  /** Rune of Enchantment: each Shop-spell cast gives your minions +1/+1 (permanent). */
  runeEnchantment?: boolean;
  /** Rune of the Crown: once `spellsCast` reaches `per`, your spells give +attack/+health extra. */
  runeCrown?: { per: number; attack: number; health: number };
  // ── Set 3 batch 2 (2026-09-16) — tranche A (Spirit / Celestial runes). Amount-carrying fields ACCUMULATE per
  //    copy (a duplicate doubles the output); boolean flags fire once per copy via `runeStacksOf` at the site. ──
  /** Rune of the Chosen Vessel: whenever you play a Spirit, your LEFT-MOST minion in hand +a/+h. */
  runeChosenVessel?: { attack: number; health: number };
  /** Rune of Deep Currents: whenever you play a Spirit, `count` random friendly board Spirits +a/+h. */
  runeDeepCurrents?: { count: number; attack: number; health: number };
  /** Rune of the Traveling Festival: random Revelers conjured at every turn setup (the count = copies held). */
  runeRevelerDrip?: number;
  /** Rune of the Traveling Festival: the extra a Reveler SALE pays on the stat(s) it grants, on top of the shared
   *  value (Flame → +attack more Attack, Tide → +health more Health, Grove → both). Read by `revelerSell`. */
  revelerExtra?: { attack: number; health: number };
  /** Rune of the Growing Chorus: the Reveler ids PLAYED since the last reset (one per type); when all three are
   *  in, board + hand gain +a/+h, `revelerX` rises by `improve` and the list resets. */
  runeGrowingChorus?: { attack: number; health: number; improve: number; played: string[] };
  /** Rune of Charted Skies: after the `at`-th spell cast each turn (every kind — `spellIdsThisTurn`), a copy of a
   *  random copyable one of those `at` lands in hand. Once per turn. */
  runeChartedSkies?: { at: number };
  /** Rune of Falling Embers: the extra every Star Crash cast in the shop grants (both landings). Read by the
   *  Star Crash factory AND its live text (`spellDisplayText`), so the card prints the value it grants. */
  starCrashBonus?: { attack: number; health: number };
  /** Rune of Festival Wages: every `REVELER_METER` Revelers sold this turn (`revelersSoldThisTurn`), the next card
   *  bought costs 0 (one charge per copy held). */
  runeFestivalWages?: boolean;
  /** Revelers SOLD this turn — the shared meter Festival Wages and the Festival Circuit read ("after you sell 3
   *  Revelers": every third sale pays). Reset each wave. */
  revelersSoldThisTurn?: number;
  /** Free-card charges (Festival Wages): the next `n` Shop buys — minion OR spell, either row — cost 0.
   *  Spent one per buy; carries across turns until spent. */
  nextCardFree?: number;
  /** Rune of the Meteor Shower: the turn's first Star Crash cast hands over another. */
  runeMeteorShower?: boolean;
  meteorShowerUsedThisTurn?: boolean;
  /** Rune of the Astral Refrain: after the `at`-th spell cast each turn (every kind), 2 copies of the SECOND one
   *  land in hand (a Gift is never copied). Once per turn. */
  runeAstralRefrain?: { at: number };
  /** EVERY spell cast this turn, by id, in cast order — Shop spells, Rubies, Clues and Gifts alike (owner
   *  2026-09-18: "ALL spells count"); a reward TOKEN (Goldcrafter, Implosion…) still counts as nothing, the standing
   *  rule. A multiplied cast lists its id once per resolution. Feeds Charted Skies / the Astral Refrain and their
   *  `x/3` tallies; both pay at exactly `at` entries, so the list is honest past 3. Reset each wave. */
  spellIdsThisTurn?: string[];
  /** Rune of the Astral Draft: a Shop-spell Discover at every turn setup whose pick casts an additional time. */
  runeAstralDraft?: boolean;
  /** The OPEN Discover's extra-cast stamp (Astral Draft): the pick arrives with `extraCasts` set to this.
   *  Cleared with the other per-offer Discover modifiers when the pick is taken. */
  discoverExtraCasts?: number;
  /** Rune of the Dream Mirror: EVERY hand-minion stat gain is mirrored onto a random board minion (no per-turn
   *  latch — owner 2026-09-18). */
  runeDreamMirror?: boolean;
  /** Rune of Waking Dreams: every hand-minion stat gain gives your board minions +a/+h. */
  runeWakingDreams?: { attack: number; health: number };
  /** Rune of Shared Revelry: the first Flame / Tide / Grove Reveler SOLD each turn fires its sell effect twice. */
  runeSharedRevelry?: boolean;
  /** …the Reveler ids already doubled this turn (one per type). Reset each wave. */
  revelryDoubledThisTurn?: string[];
  /** Rune of the Grand Procession (Epic): the first `n` Revelers PLAYED each turn return a plain copy to hand. */
  runeProcessionPlay?: number;
  processionPlayedThisTurn?: number;
  /** Rune of the Festival Circuit: every `runeFestivalCircuit` Revelers SOLD this turn (`revelersSoldThisTurn`) hand
   *  over a random Celestial; while held, `revelerSell` pays your Celestials too. */
  runeFestivalCircuit?: number;
  /** Rune of the Lapidary (owner rework 2026-08-11): End of Turn, play a Ruby on a random minion for every
   *  card played this turn. Runs as a VIRTUAL recurring-EoT entry (see `recurringEotEffects`). */
  runeLapidary?: boolean;
  /** Rune of the Deep: a random minion of this tier on purchase, then again every `runeDeepEvery` turn setups. */
  runeDeep?: number;
  /** Rune of the Deep's cadence (owner 2026-10-07: "Repeat every 2 turns"). Absent = every turn setup, which is
   *  what a run that bought the Deep before the cadence existed keeps doing (its saved state has no field). */
  runeDeepEvery?: number;
  /** Turn setups since the Deep last paid; the payout fires when it reaches `runeDeepEvery`, and the badge's
   *  x/N countdown reads the same number. */
  runeDeepTick?: number;
  /** Rune of the Guiding Candle: refreshes left THIS TURN that draw only `tier` minions. Reset each turn. */
  runeGuidingCandle?: { count: number; tier: number; left: number };
  /** Rune of the Muster: armed free refreshes stocked with plain copies of the board, spent one per refresh.
   *  A NUMBER counts armed musters (a duplicate re-arms — owner one-shot ruling 2026-08-27: two copies make
   *  the first TWO refreshes musters); legacy saves hold `true` = 1. */
  runeMuster?: number | boolean;
  /** Rune of the Foundry: minions sold toward `per` — a random Dragon each time it fills. */
  runeFoundry?: { per: number; sold: number };
  /** Rune of the Voicekeeper (owner batch 2026-10-07): every `per` `tribe` minions sold → a plain copy of one of
   *  them. `sold` holds the card ids sold since the last payout (in sale order), so the pick is "one of those 3". */
  runeVoicekeeper?: { per: number; tribe: Tribe; sold: string[] };
  /** RUNE-OWNED EQUIPMENT (owner batch 2026-10-07): `{ runeId, equipmentId }` for every owned `runeEquip` rune, in
   *  purchase order. Re-granted at every Start-of-Turn rebuild after the board's Equipment, so it is held for the
   *  rest of the run with no body behind it. Run state, so saves, replays (state replay) and restores carry it. */
  runeEquipment?: { runeId: string; equipmentId: string }[];
  /** Rune of the Corrupted Tome: a Triple Reward grants two. */
  runeCorruptedTome?: boolean;
  /** Rune of the Groveweaver: a Groveweaver's summon grant also lands on the Groveweaver. */
  runeGroveweaver?: boolean;
  /** Rune of Shared Pour: the first Dwarven Ale each turn casts one extra time. */
  runeSharedPour?: boolean;
  /** Rune of the Aftermarket: the first minion sold each turn feeds the current Shop its base stats. */
  runeAftermarket?: boolean;
  /** Rune of Spellhide: the turn's first stat-granting Shop spell cast on a Beast, re-cast at Start of Combat. */
  runeSpellhide?: boolean;
  spellhidePending?: { spellId: string; uid: string }[];
  spellhideUsedThisTurn?: boolean;
  /** Rune of the Last Word: the turn's first sold Dragon-with-a-Shout triggers it on the way out. */
  runeLastWord?: boolean;
  lastWordUsedThisTurn?: boolean;
  /** RUNE OF BEQUEATHED SECRETS (Set 3 Dragon Epic, owner 2026-10-21): the turn's first Dragon sale has been spent
   *  (whether or not that Dragon had Whisper stats to give). Cleared at the turn flip. */
  bequeathedUsedThisTurn?: boolean;
  /** RUNE OF THE OPENED VAULT (Set 3 Dragon Epic, owner 2026-10-21): a Jar of Secrets activation armed the double; the
   *  next Whisper cast from hand spends it. One charge at most ("your next Whisper"); it waits across turns until
   *  spent, like every earned one-shot. */
  openedVaultArmed?: boolean;
  /** LAST CALL (Set 3 Dwarf rune, owner 2026-10-23: "After you Sell 3 minions, your next Dwarven Ale casts twice."):
   *  armed by the rune's `sell` threshold trip, spent by the next Dwarven Ale cast from hand (which casts once more per
   *  copy held). One charge waiting at most (the Opened Vault shape): a trip while armed adds nothing. Carries across
   *  turns until spent. */
  lastCallArmed?: boolean;
  /** LAST ORDERS (Cascades spell): "Your next Ale this turn casts twice." One charge per cast of the spell; the
   *  next Dwarven Ale cast from hand casts that many additional times (`spellCasts`), then the charges are spent
   *  (`spendLastCall`). Cleared at the turn boundary. */
  lastOrdersArmed?: number;
  /** RETURN CUSTOMERS (Set 3 Dwarf Epic, owner 2026-10-23): Dwarves Sold this turn that already returned a plain copy
   *  (the first `RETURN_CUSTOMERS_PER_TURN` each turn do). Reset at the turn flip. */
  returnCustomersThisTurn?: number;
  /** Rune of the Runic Hoard: a Shop spell copied to hand gives your Dragons +1/+1. */
  runeRunicHoard?: boolean;
  /** Rune of the Banquet Hall (owner 2026-09-23): the turn's first buy hands its stats to 2 random friendly minions. */
  runeBanquetHall?: boolean;
  banquetUsedThisTurn?: boolean;
  /** Rune of the Five Banners (owner rework 2026-09-23): End of Turn, one friendly minion of each type +5/+4.
   *  Runs as a VIRTUAL recurring-EoT entry like the Lapidary (see `recurringEotEffects`). The old Start-of-
   *  Combat flag `questFlags.runeFiveBanners` is no longer authored but still resolves for pinned replays. */
  runeFiveBanners?: boolean;
  /** Season 1: the Health half of its grant (absent = the shipped +4). */
  runeFiveBannersHealth?: number;
  /** Rune of Lassoing (owner rework 2026-09-23): whenever Lasso is cast in the shop, your minions gain +2/+2. */
  runeLassoing?: boolean;
  /** Rune of the Crucible Choir: End of Turn, the left-most Shout then the left-most Echo. */
  runeCrucibleChoir?: boolean;
  /** Elder's Voice (owner rework 2026-11-21): End of Turn, the first Shout played this turn fires twice. A run from
   *  before the rework holds it as `questFlags.runeEldersVoice` instead (`eldersVoiceHeld` reads both). */
  runeEldersVoice?: boolean;
  /** Rune of Full Measure: Baby Gastrid's grant also pays Attack, 1:1 with the Health. */
  runeFullMeasure?: boolean;
  /** Rune of Mountain Trade: a Mountainbond Ruby play also hands over a random Dwarven Ale. */
  runeMountainTrade?: boolean;
  /** Rune of Open Appetite: Appetite Agent's aim loses its Demon-only restriction. */
  runeOpenAppetite?: boolean;
  // ── Set 3 batch 2 (2026-09-16), tranche C ──
  /** Rune of Amplification: Equipment you do not activate this turn becomes AMPLIFIED at End of Turn (its next
   *  activation triggers twice; max 1 stack per Equipment — see `PlayerEquipmentState.amplified`). */
  runeAmplification?: boolean;
  /** Rune of the Grand Workshop (Epic): Amplify every held Equipment now, and again every Start of Turn. */
  runeGrandWorkshop?: boolean;
  /** Rune of the Red Giant (Epic): whenever the Starform Consumes a Shop minion it has a 50% chance to ALSO
   *  Consume a Shop spell — you get a copy of that spell, the token gains +8/+8. Seeded (`rngCursor`). */
  runeRedGiant?: boolean;
  /** Rune of Soul Script: the Starform COUNTS AS UNDEAD — the token's stand-in carries `addedTribes: ['undead']`
   *  (every `isTribe` watcher / consume sees an Undead), Undead-aimed friendly spells may aim it, the Undead
   *  Aura (`undeadBuyAtk`) and "your Undead +X" Shop buffs land on it. */
  runeSoulScript?: boolean;
  /**
   * RUN-LEVEL TYPE OVERRIDES (Rune of Drakko, owner 2026-10-03: "this makes all drakkos in shop and everywhere a
   * dragon/spirit. it isnt a new minion, it's just a drakko that has new types"). Card id → the extra tribes EVERY
   * copy of that card has for the rest of the run: Shop offers, hand, board, Gilded copies, Discover picks, combat.
   * ONE source of truth, read by the shared tribe predicates: `defIsTribe(def, t, state)` / `hasRunTribe` for
   * def- and id-level checks (pools, Shop offers, the played-this-turn tallies), and, for instance checks, the
   * `addedTribes` that `syncRunTribes` stamps on every board / hand copy (which is also what carries it into
   * combat and onto recorded snapshots). Union-only and idempotent: a second Rune of Drakko changes nothing.
   */
  cardTribes?: Record<string, Tribe[]>;
  /** Rune of Gambling (2026-09-17): every Gamble grants BOTH a random minion AND a random spell of the rolled tier. */
  runeGambleBoth?: boolean;
  /** Rune of the Broodmaster: a Broodwright's Imp buff also lands on the Broodwright. */
  runeBroodmaster?: boolean;
  /** Rune of the Second Life: your Scavvers carry Taunt + Rise. */
  runeSecondLife?: boolean;
  /** Rune of Shared Reflection: the first Shop spell cast on each Mirrorwing per turn also casts on its
   *  adjacent Dragons. */
  runeSharedReflection?: boolean;
  /** Rune of the Unbroken Vein: a Veinbreaker applies BOTH Choose One options, no prompt. */
  runeUnbrokenVein?: boolean;
  /**
   * CHOOSE-ONE "BOTH" CHARGES — how many of the NEXT Choose One cards played this turn resolve every branch.
   *
   * A count rather than a flag because two cards spend it and they scale differently: Forked Crown refreshes
   * it at the start of each turn (1, or 2 Gilded), and Prismpick Artificer's Equipment adds to it mid-turn.
   * Both read through `chooseBothActive`, the single chokepoint that already answers "does this card resolve
   * both branches", so neither card needs its own hook in the play path.
   *
   * Cleared at the turn boundary with the rest of the per-turn counters — "this turn" is the whole promise.
   */
  chooseBothCharges?: number;
  /** Rune of Living Growth: each Growth Mushy creates improves the Growth spell permanently. */
  runeLivingGrowth?: boolean;
  /** Living Growth's accrued improvement — added to every Growth cast (shop and combat). */
  growthBonus?: number;
  /** Per-turn gates for the two above — reset at the turn rollover. (Rune of Hoardcalling left this family on
   *  2026-09-23: it is a `shout` threshold now — see `runeThresholds`.) */
  sharedPourUsedThisTurn?: boolean;
  aftermarketUsedThisTurn?: boolean;
  /** Rune of the Conduit: every Ruby played bounces its stats to one extra random friendly minion. */
  runeConduit?: boolean;
  /** Rune of the Vault: 10 Gold when the shop first reaches tier 5. Cleared when paid. */
  runeVault?: boolean;
  /** Rune of Lorekeeping: a Shop spell cast ON a minion gives it an extra +4/+4. */
  runeLorekeeping?: boolean;
  /** Rune of Thrift: stat-granting Shop spells cost 2 less. */
  runeThrift?: boolean;
  /** Rune of the Flagship: each Shop-spell cast gives your Dwarves +2/+2. */
  runeFlagship?: boolean;
  /** Rune of the Brew: each Gold spend gives a random friendly Dwarf +4/+3. */
  runeBrew?: boolean;
  /** Rune of Transcription: the next N bought minions each come with a free copy. Counts DOWN. */
  runeTranscription?: number;
  /** Rune of the Treasure Map: [turns remaining, payout]. Ticks at turn start; pays and clears at 0.
   *  LEGACY single slot — new purchases go through `runeTreasureMaps` (an array, so a duplicate schedules a
   *  SECOND payout instead of resetting the first countdown — owner one-shot ruling 2026-08-27). Old saves
   *  holding this field still tick and pay it. */
  runeTreasureMap?: { turns: number; gold: number };
  /** Rune of the Treasure Map purchases in flight — each entry is its own countdown + payout. */
  runeTreasureMaps?: { turns: number; gold: number }[];
  /** Rune of the Golden Splinter: pay a random Golden T`tier` minion when Gold reaches `at`. Once — cleared. */
  runeGoldenSplinter?: { at: number; tier: number };
  /** Rune of Transfusion (Epic): whenever a Demon Consumes Fodder, your leftmost minion also gains the Fodder's stats. */
  runeTransfusion?: boolean;
  /** Rune of Endless Appetite (Epic): the FIRST Fodder Consume each turn fans out — every OTHER friendly Demon
   *  Consumes a copy of the same Fodder. */
  runeEndlessAppetite?: boolean;
  /** Rune of Held Strength (Epic, owner rework 2026-08-27 — was a one-shot on purchase): Start of Combat,
   *  your left and right-most minions gain the stats of the left-most (non-spell) card in your hand. Armed
   *  here; the held stats are read live at combat build (`questCombatMods`), and a duplicate fires the grant
   *  once per copy. */
  runeHeldStrength?: boolean;
  /** Rune of the Conductor (Epic): at the start of every shop, trigger all your End of Turn effects. */
  runeConductor?: boolean;
  /** Rune of Mastery (Epic): whenever one of your effects Improves, it improves an additional time — every
   *  Improve-text card's improvement step applies ×2, in the shop AND in combat (via QuestCombatMods). */
  runeMastery?: boolean;
  /** Attachments (Magnetic cards) PLAYED this turn — Tempering/Replication's "first each turn" gate. Reset each wave. */
  attachmentsThisTurn?: number;
  /** Shout (Battlecry) minions played this turn + the board uid of the FIRST one — Rune of Refrain. Reset each wave. */
  shoutsThisTurn?: number;
  /** Balance 9/23 — Rune of Ancestral Roar: Shout FIRES triggered this turn (every `lastShoutFires` tick, so a
   *  Drakko repeat is a second Shout, matching the Shout quest objective). Read at End of Turn for the lump
   *  "+6/+6 for every Shout you triggered this turn"; the badge prints it live. Reset at the rollover. */
  shoutFiresThisTurn?: number;
  firstShoutUid?: string;
  /** Fodder Consumes performed this turn — Endless Appetite's "first each turn" gate. Reset each wave. */
  consumesThisTurn?: number;
  /** The FIRST spell cast this turn (Rune of Recurrence recasts it at End of Turn). Reset each wave. */
  firstSpellThisTurnId?: string;
  /** Weld FX signal (2026-07-18): monotonic seq + EVERY uid that gained an Attachment on this weld, and
   *  whether it came from a hand-PLAYED Magnetic (the card slides in first) or an AUTO effect (Banksly,
   *  Combinator, Cling Drones, Money Bots). Plural because ONE weld can land on several minions: a Beatbot
   *  MIRRORS every weld onto itself, so the host and every Beatbot must all animate. Pure display metadata —
   *  never read by the sim. Never cleared; the UI dedupes against a ref of the last-seen seq. */
  weldFxSeq?: number;
  /** Bumped whenever SPELL POWER GOES UP this action, by any source and any amount (Cinderwing Matron's
   *  Shout, a quest reward, a rune, the hero's amplify …) — the UI fires the Spell Power FX (rising arrows +
   *  blast + the floating gain) once per bump. One-shot, like `swapFxSeq`. Stamped from the before/after
   *  state delta rather than a per-action scratch field, so a batch of dispatches can't drop it the way the
   *  weld FX once did. */
  spellPowerFxSeq?: number;
  /** The spell-power INCREASE to print alongside that FX (Attack / Health), captured at stamp time so the
   *  number is the gain this action produced rather than whatever the run drifts to before the UI reads it.
   *  Two stats because spell power is a PAIR — Cinderwing Matron grants Health only. */
  spellPowerFxAtk?: number;
  spellPowerFxHp?: number;
  /** The uid of the card that drove the gain, so the flourish plays OVER it rather than over the row
   *  (owner ask 2026-07-21). Absent when the source isn't a card the player acted on — a quest reward or a
   *  rune tick — and the UI falls back to the shop row for those. Since 2026-12-23 a rune, the hero's power and a minion
   *  that watched the action name themselves (`spellPowerBy`), so only a true orphan is left without one. */
  spellPowerFxUid?: string;
  /** Scratch: see `spellPowerBy`. Never present once an action has finished. */
  spellPowerFxBy?: string;
  /** Bumped whenever RUBY POWER (`rubyBonus`) GOES UP this action, by any source and any amount — the Ruby-side
   *  sibling of `spellPowerFxSeq`, and stamped the same way: from the before/after state delta, so a batch of
   *  dispatches can't drop it. Covers the shop, End of Turn, and the combat carry-back (Veinbreaker's Avenge
   *  raises Ruby strength mid-fight and it settles here). One-shot; the UI dedupes against the last-seen seq. */
  rubyPowerFxSeq?: number;
  /** The ruby-power INCREASE to print alongside that FX (Attack / Health), captured at stamp time. A pair for
   *  the same reason spell power is — a source can grant Health only. */
  rubyPowerFxAtk?: number;
  rubyPowerFxHp?: number;
  /** The uid of the card that drove the gain, so the flourish plays OVER it. Absent for sourceless gains (a
   *  quest/rune tick, or the combat carry-back, whose source unit is gone by settle) — the UI falls back to the
   *  hand's Rubies for those, which is what actually got stronger. */
  rubyPowerFxUid?: string;
  /** Bumped once per action in which one or more RUBIES LANDED on board minions — the recruit-phase half of the
   *  Ruby-landed cue (the combat half rides the `ruby` flag on the `buff` combat event). Distinct from
   *  `rubyPowerFxSeq` above, which fires when your Rubies get STRONGER and explicitly never per cast: this one
   *  is per cast and says nothing about strength.
   *
   *  Derived from the before/after delta of each board card's `rubiesOnThisTurn` rather than stamped by the
   *  play path, for the same reason the two power cues are: a scratch field set mid-action can be swallowed by
   *  React batching, and `rubiesOnThisTurn` is already bumped by `fireOnRubyPlayed` for EVERY recruit Ruby —
   *  your drag from hand, Crownvein's board-wide play, End of Turn mints, all of it — so one delta covers
   *  every source without touching a single play site. */
  rubyLandedFxSeq?: number;
  /** QUEST (minion keyword), PRESENTATION ONLY: the Quest minions that completed in the Shop on the action that last
   *  bumped `minionQuestFxSeq`, with the reward kind. Seq-gated like the payloads above; never read by the sim. For an
   *  `evolve` reward `cardId` is the form it became and `from` the card it was. A Quest that completes mid-fight logs
   *  `minionQuestComplete`, and the evolve its settle applies to the board card is not stamped (R-EVOLVE-ART-01). */
  minionQuestFxSeq?: number;
  minionQuestFx?: { uid: string; cardId: string; reward: MinionQuestReward['kind']; from?: string }[];
  /** Every card a Ruby landed on this action — board minions first, then TAVERN OFFERS (a Ruby targets `any`,
   *  so it can buff a minion before you buy it). A LIST, not a single uid, because one card can play Rubies
   *  across the whole board (Frenzied Excavator, Ruby Excavation); the UI staggers the cue down this list so a
   *  seven-minion play reads as a sweep instead of one indistinct flash.
   *
   *  Measured off the 'Ruby' BUFF COUNT rather than `rubiesOnThisTurn`, because that counter only moves via
   *  `fireOnRubyPlayed` and two live paths skip it — the offer path deliberately, Frenzied Excavator's
   *  `battlecryPlayRubiesAll` apparently by oversight. Every path that applies a Ruby goes through
   *  `addBuff`/`addOfferBuff`, so their per-source count is the one probe that sees all of them. Not stamped on
   *  the combat-settle actions: the carry-back re-labels mid-fight Ruby gains as 'Ruby' buffs, and the replay
   *  already played this cue for those. */
  rubyLandedFx?: RubyLandedFx[];
  /**
   * SPECIAL-RUBY RIDERS this action (owner Ruby batch 2026-09-24) — presentation only, nothing in the sim reads it
   * back. One record per rider that FIRED, on the Ruby's direct target: `ripple` (the target takes its second
   * cast, so the shop spaces its two gems apart), `devour` (Dark Ruby: the target's gems play Ruby → consume →
   * Ruby, the consume ghost waiting for the first gem) and `gold` (Golden Ruby: Paymaster Pimm's coin cue on the
   * target). A Splintered bounce needs no record: it rides `bounceFx` like every Ruby hop. Cleared per action at
   * the top of `reduce`, seq-bumped per record — the `bounceFx` contract.
   */
  rubyRiderFx?: { uid: string; rider: RubyRider }[];
  rubyRiderFxSeq?: number;
  /**
   * SHOP DEATH + ECHO CUES (owner ask 2026-08-28). The shop has no beat playback — only End of Turn plays
   * beats — so these two visuals ride the same per-action scratch channel every other shop FX uses.
   *
   *   · `death`: the body died or was destroyed → the authored `death-dissolve`.
   *   · `echo`:  an Echo TRIGGERED → `pixiFx.deathrattle`, the same skull-shatter combat plays. Fired from
   *              ANY source — a shop destroy, Ossuary Rite, Rune of the Reliquary, a Gravetwin's copy —
   *              because the owner's rule is that an Echo looks like an Echo wherever it happens.
   *
   * One entry per event, in fire order. Cleared at the top of `reduce` like the other scratch buffers, and
   * seq-gated by `shopFxSeq` so a repeated payload still fires exactly once per action.
   */
  /**
   * EQUIP / RE-EQUIP CUES (owner ask 2026-08-28). Per-action scratch, on the same channel every other shop FX
   * uses — the shop has no beat playback, so the animation rides a cue list rather than a beat.
   *
   * One entry PER SOURCE BODY, in board order: duplicate Equip minions collapse into ONE selector entry but
   * each still gets its own re-equip flash, which is what the handoff asks for.
   */
  equipFx?: EquipFx[];
  /** Monotonic gate for `equipFx` — the UI plays a batch when this changes, never on payload identity. */
  equipFxSeq?: number;
  shopDeathFx?: ShopDeathFx[];
  /** The Echoes a Sylus made go off again this action, in order (R-SYLUS-ECHO-AGAIN-01). Same per-action contract. */
  echoAgainFx?: EchoAgainFx[];
  echoAgainFxSeq?: number;
  /** Monotonic gate for `shopDeathFx` — the UI plays a batch when this changes, never on payload identity. */
  shopFxSeq?: number;
  /** Transient per-action scratch: the offers Veinstorm just gemmed (set by `stampVeinstormRubies`'s callers,
   *  cleared at the top of `reduce`). Read once in the post-action FX block, which turns it into `veinstormFx`
   *  AND excludes these uids from `rubyLandedFx` so a gemmed offer never fires both the span and the per-card
   *  cue. Not the signal itself — the seq-bumped `veinstormFx` below is what the UI watches. */
  veinstormStamped?: VeinstormFx;
  /** The Veinstorm shop-gem signal — the offers gemmed + whether it was a refresh. Seq-gated like the other FX
   *  payloads so the UI fires once per action even if the payload repeats. */
  veinstormFx?: VeinstormFx;
  veinstormFxSeq?: number;
  /** The RUN-WIDE shop-buff signal — every offer gained +A/+H from `tavernBuyBonus`. Seq-gated like the other
   *  FX payloads so the UI fires once per action even if the payload repeats. Set in the post-action FX block
   *  by diffing the channel, so any future card or quest that raises it animates with no extra wiring. */
  shopBuffAllFx?: ShopBuffAllFx;
  shopBuffAllFxSeq?: number;
  /** Who buffed which Shop minion this action (`shopStir.ts`), one record per source per fire. Per-action scratch, cleared
   *  at the top of `reduce`; the seq says it is new. */
  shopStirFx?: ShopStirFx[];
  /** Keywords a RUNE gave a card this action, so the beam can leave its badge (R-RUNE-KEYWORD-GIVEN-01). Per-action scratch. */
  runeKeywordFx?: { rune: string; uid: string; keyword: Keyword }[];
  shopStirFxSeq?: number;
  /** TRANSIENT (cleared by the reducer / the End-of-Turn projection after it stamps the FX): the card id
   *  `applyRunShopBuff` was last called on behalf of this action. Presentation-only — the FX stamp is still
   *  DIFFED off `tavernBuyBonus`; this only names who did it. */
  shopBuffAllSource?: string;
  /** Board/hand uids a RUNE buffed this action (shop phase) — the UI plays `rune-buff-unit` on each. Diffed
   *  from `runeBuffMagnitude` so any rune buff, from any of the ~30 sites, animates with no per-site wiring.
   *  Seq-gated like the other FX payloads. Combat + End-of-Turn rune buffs ride their own channels. */
  runeBuffFxUnits?: string[];
  runeBuffFxSeq?: number;
  /** Quest/rune End-of-Turn rewards that TRIGGERED a specific unit this action — one entry per proc, in fire
   *  order. The UI draws a gold tendril from that quest's node to the unit it hit (owner ask 2026-07-21).
   *  Source is the effect id (the node is looked up from it), not the quest id, because runes grant these too
   *  and a rune has its own badge in the same row. Cleared per action like the other transient FX fields. */
  questTendrilFx?: { effect: string; uid: string }[];
  /** Bumped when `questTendrilFx` is refilled, so the UI fires once per action even if the list repeats. */
  questTendrilSeq?: number;
  /** SHOUT CHAIN LINKS (R-SHRIEKER-BEATS-01, owner 2026-10-10: "dawnclaw and mykel should also do one at a time"):
   *  one entry per Shout a Dawnclaw / Ryme Echo or a High King Mykel triggered THIS action, in fire order (left
   *  neighbour first). `fxStart`/`fxEnd` bound the `recruitBuffFx` records that fire produced, so the Shop can play
   *  the trigger-er's tendril to the Shout's owner, THEN that Shout's buffs, one fire at a time. Display metadata
   *  only (no RNG, no stats); cleared per action like `questTendrilFx`. End of Turn presents the same fires from
   *  the beat batch instead and skips these at its commit. */
  shoutLinkFx?: { fromUid: string; fromCardId: string; toUid: string; fxStart: number; fxEnd: number }[];
  /** Bumped when a `shoutLinkFx` entry is stamped, so the UI fires once per action. */
  shoutLinkFxSeq?: number;
  /** PRESENTATION ONLY (R-FX-EPIC-FIRE-01): the board uids of the EPIC multipliers (Drakko, Sylus, Chronos, Yazzus,
   *  Uron, Zyff, Elderhorn, Orivax, Attachment Conductor) that added fires this action, in fire order, so each plays
   *  its On Watcher effect. No RNG, no stats; cleared per action like `shoutLinkFx`. */
  epicFireFx?: string[];
  /** Bumped when `epicFireFx` gains an entry, so the UI fires once per action. */
  epicFireFxSeq?: number;
  /** PRESENTATION ONLY (R-DRAKKO-BEAT-01): the Shouts a Drakko made go off again this action, in order. Same per-action
   *  contract as `epicFireFx`. */
  shoutAgainFx?: ShoutAgainFx[];
  shoutAgainFxSeq?: number;
  weldFxUids?: string[];
  weldFxKind?: 'play' | 'auto';
  /** `weldFxSeq` as of the start of the current action — lets `stampWeldFx` tell its first stamp of an
   *  action (replace `weldFxUids`) from later ones (accumulate) without `reduce` clearing the payload,
   *  which raced React's dispatch batching. Bookkeeping only; never read by the sim or the UI. */
  weldFxBaseSeq?: number;
  /** Consecutive combat losses (a win resets; a draw preserves) — the matchmaking loss-streak softener input. */
  lossStreak?: number;
  /** The run's own lifetime tally for display (Refreshes, minions bought and sold, the round each Tier was reached),
   *  written by `reduce` from the action's diff (displayTally.ts, R-SPECTATE-GAMESOFAR-01). Never read by the sim. */
  tally?: DisplayTally;
  /** The once-per-streak softener already influenced a pick this streak — disarmed until a win re-arms it. */
  streakSoftened?: boolean;
  /** Food for Gold (Demon greater): armed reward — every `per` Gold spent adds a Fodder to the next shop and
   *  bumps the run-wide Fodder aura by +attack/+health. `foodForGoldTick` carries the sub-`per` Gold remainder. */
  foodForGold?: { per: number; attack: number; health: number };
  foodForGoldTick?: number;
  /** Twin Sun Oath (Dragon capstone): every Shout you trigger buffs your leftmost + rightmost board minion by
   *  this much (+atk/+hp), for the rest of the run. Absent = not armed. */
  shoutEdgeBuff?: { attack: number; health: number };
  /** Rune of the Drake Skull (balance 9/23): every Shout you trigger buffs your left- and right-most minion OF
   *  THIS TRIBE. Kept apart from the untribed `shoutEdgeBuff` (Twin Sun Oath) so the two never merge into one
   *  target rule; stacks additively per copy held. */
  shoutEdgeTribeBuff?: { tribe: Tribe; attack: number; health: number };
  /** Dragon Shout rewards. `shoutExtraAlways` = permanent extra Battlecry triggers (Hoardwake / The Hoard Wakes,
   *  stacks like Drakko). `shoutFirstDoubleEachRound` = the first Shout you play each turn triggers twice (Warm
   *  Embers); `shoutFirstUsedThisTurn` tracks whether that turn's freebie is spent. Absent = off. */
  shoutExtraAlways?: number;
  /** GIFT — Demand an Encore: extra Shout triggers for THIS TURN only (the turn-scoped sibling of
   *  `shoutExtraAlways`, which is permanent). Summed by `shoutFireCount` in the shop, threaded into
   *  combat as `questCombatMods.encoreExtra` (R-TURN-01, owner ruling 2026-08-27: "this turn" runs shop
   *  through that turn's combat), and cleared at the turn rollover. */
  shoutExtraTurn?: number;
  /** GIFT — Royal Allowance: once cast, every Start of Turn grants another Gold Pouch for the rest of the run. */
  giftAllowance?: boolean;
  /** GIFT — Arcane Clearance: Shop Spells cost this much less THIS TURN (cleared on wave advance). Distinct
   *  from `spellCostMod`, which is the permanent run-wide channel. */
  spellCostOffTurn?: number;
  /** GIFT — Friends and Family: shop MINIONS cost this much less this turn (cleared on wave advance). */
  minionCostOffTurn?: number;
  /** Per-ACTION scratch: hand-card uids `fireOnGainCard` has already fired for this action. The chokepoint
   *  helpers (`conjureToHand`, `mintRubies`) fire as they push — that is their documented contract — while
   *  `reduce` ALSO diffs the hand so the ~17 other insertion sites can't silently skip the trigger. This ledger
   *  is what keeps the two from double-firing on the same card. Cleared at the top of every action. */
  gainCardFiredUids?: string[];
  /** Per-action: board uids whose Attack gain ALREADY dispatched its `onGainAttack` reactors + watchers inside
   *  the action — the per-card End-of-Turn waves (Striker / Kringle) fire them per WAVE so "when a Dwarf gains
   *  Attack" pays once per card played (owner 2026-09-09). The action-boundary diff and the End-of-Turn
   *  projection skip these, or the same gain would dispatch twice. Cleared at the top of every action. */
  gainAttackFiredUids?: string[];
  /** Per-action: the Starform stat gain ALREADY dispatched as `starformGained` inside the action (`buffStarform`
   *  and the Starform's own consume fire as they land). `reduce` diffs the Starform offer at the action boundary
   *  and fires only the REMAINDER (a hero-power Fortify, Apples, a Veinstorm stamp, …), so every growth path
   *  reaches Twin Star exactly once. Cleared at the top of every action. */
  starformGainFired?: { attack: number; health: number };
  /** Per-action: the Shop spells an Equipment activation CAST this action (Pourman's Keg's Ale picks), in cast
   *  order. Stamped onto the `use` EquipFx cue so the UI plays each spell's own cast animation + clip from the
   *  slot. Cleared at the top of every action. */
  equipmentSpellCasts?: string[];
  /** Per-action: the BOARD bodies an Equipment's own effect buffed this action, in the order it picked them, with
   *  the gain each pick added. Read by the `use` cues of an Equipment flagged `useFxTargetsBuffed` (Spiritbinder)
   *  so its def flies at the body it chose — ONE cue per entry (owner 2026-09-22: "one beam per fire"). Display
   *  metadata only: no RNG, no stats. Cleared at the top of every action, and each activation reads only the
   *  entries pushed since its own mark (see `buffedFxTargets`). */
  equipmentFxBuffed?: { uid: string; attack: number; health: number }[];
  /** FUNERAL ON LOAN: the uid of a board body that occupies its slot but is ALREADY DOOMED — the borrowed
   *  minion, spliced in only so positional Echoes (Dawnclaw's neighbours, Legion Shepherd's counting) see a
   *  real board, and removed the instant its Echo finishes. Summon capacity must not count it: it is leaving,
   *  so its slot is free for whatever its own Echo summons (owner report 2026-08-26 — an Echo that summons did
   *  nothing on a 6-body board, because the borrowed body made it read as 7). Transient, one action wide. */
  vacatingUid?: string;
  /** A body that has LANDED and is about to die — the shop's two-step death (owner design 2026-08-28: "the
   *  minion should be coded to literally land as if it was played, but then the immediate next action is that
   *  it is destroyed").
   *
   *  Funeral on Loan's borrowed minion really takes its slot, and Graverobber's victim is really still there,
   *  for one committed state — so the UI draws a minion landing and then dying, instead of a board that
   *  silently has one fewer card. The follow-up is the `resolveShopDeath` action.
   *
   *  IT CAN NEVER LINGER. Every other action resolves it FIRST (`settlePendingDeath`), and deserialize
   *  resolves it on load, so gameplay is identical whether or not the UI ever dispatches the follow-up: a bot,
   *  a test or a replay that just keeps acting gets the same result as a player who watched the animation. */
  pendingDeath?: {
    uid: string;
    /** `loan` also fires the borrowed card's Echo on resolve; `destroy` has already fired its Shout. */
    kind: 'loan' | 'destroy';
  };
  /** The run has already taken its ONE Epic Runeforge early (Rune of the Ornate Clock: "next turn instead of
   *  turn 9"), so the standing turn-9 forge must not also open. */
  epicForgeClaimed?: boolean;
  /** Set 2 — Elderhorn (Choose One). Extra fires its chosen mode grants to BEAST triggers:
   *  `beastHuntExtra` covers RALLIES only (narrowed 2026-07-31), `beastRitualExtra` covers Echoes. Golden
   *  grants 2 instead of 1 per mode. Run-level so they survive combats, passed into the fight via
   *  `CombatSideState` (the same route `handSpellIds` takes). Absent = 0. */
  beastHuntExtra?: number;
  beastRitualExtra?: number;
  /** Set 2 — Moonhowl Mentor: how many spell-buys it has taught this turn, against its once/twice-per-turn
   *  cap. Reset each turn alongside the other per-turn counters. */
  moonhowlTeachesThisTurn?: number;
  shoutFirstDoubleEachRound?: boolean;
  shoutFirstUsedThisTurn?: boolean;
  /** Transient: how many times the LAST played Battlecry fired (Drakko + shout-repeat rewards + charges) — set
   *  during the play, read by the reducer's Shout quest tick so it counts triggers without re-consuming. */
  lastShoutFires?: number;
  /** Transient, beside `lastShoutFires`: the same fires split by the Shouting card's id, so a `shout` rune meter
   *  can leave some cards out (Rune of the Whelps never counts a Brood Whelp's Shout, owner 2026-12-11). */
  lastShoutFiresBy?: Record<string, number>;
  /** Transient per-action count of SHOP Rally fires (Rune of Lasting Cadence) — set by `fireShopRally`,
   *  read by the reducer's rally quest tick, zeroed per action like `lastShoutFires`. A shop rally counts
   *  toward the `rally` objective + Author's Hand exactly like a combat one (owner ruling 2026-08-20). */
  lastRallyFires?: number;
  /** Transient: how many Echoes (Deathrattles) fired OUT OF COMBAT this action (Grave Robber / Gravetwin / Crypt
   *  Broker / Sylus re-fires) — accumulated by `fireRecruitDeathrattles`, drained by the reducer's `deathrattle`
   *  quest tick so a recruit-phase Echo counts toward Echo quests just like a combat one. */
  lastEchoFires?: number;
  /** Transient: how many End-of-Turn effect triggers fired this End of Turn (incl. Chronos/Parliament repeats +
   *  quest recurring effects) — set by `applyEndOfTurn`, read by the reducer's End-of-Turn quest tick. */
  lastEotFires?: number;
  /** Parliament of Flame: permanent extra End-of-Turn triggers (stacks like Chronos). Folds into endOfTurnRepeats. */
  endOfTurnExtra?: number;
  /** Undead Echo rewards (fold into QuestCombatMods for `simulate`). `echoExtraAlways` = permanent extra Echo
   *  triggers (Funeral Engine, stacks like Sylus). `echoFirstEachCombat` = extra fires for the FIRST Echo each
   *  combat (Grave Contract + Last Rites, additive). `boneThroneStep` = every-N-deaths leftmost-Echo trigger. */
  echoExtraAlways?: number;
  echoFirstEachCombat?: number;
  /** The first-Echo bonus's SHOP scope (owner principle 2026-08-20: trigger multipliers follow the trigger to
   *  whatever phase it fires in): the first Echo triggered in the SHOP each turn also fires
   *  `echoFirstEachCombat` extra times. Consumed by `fireRecruitDeathrattles`, reset as each wave's shop
   *  opens — the shop analogue of combat's per-fight `firstEchoDone`. Transient bookkeeping, not a reward. */
  echoFirstUsedThisTurn?: boolean;
  boneThroneStep?: number;
  /** Mech/neutral Rally rewards (fold into QuestCombatMods). `rallyExtraAlways` = permanent extra Rally triggers
   *  (Infinite Assembly). `rallyFirstEachCombat` = extra fires for the first Rally each combat (Spark Permit /
   *  Overclocked Core, additive). `sharedCircuitWard` = Shared Circuit's SoC Ward count. */
  rallyExtraAlways?: number;
  rallyFirstEachCombat?: number;
  sharedCircuitWard?: number;
  /** Demon quests. `runFodderConsumed` = run-wide Fodder-Consumed totals (count + Σ stats) feeding `consumeFodder`
   *  / `consumeStats`. `pitWithoutEndImps` = Pit Without End's board-wipe Imp count. */
  runFodderConsumed?: { count: number; stats: number };
  /** Set when a turn-setup tavern roll injected Fodder but DEFERRED the Demon consume (because a start-of-turn
   *  modal — quest offer / Runeforge — is open). `openNextStartOfTurnModal` runs the consume once every modal
   *  clears, so the player sees the Fodder in the shop before their Demons eat it (owner 2026-07-13). */
  holdFodderConsume?: boolean;
  pitWithoutEndImps?: number;
  /** Rulebreaker (neutral) quest rewards. `dupeFirstBuyEachTurn` = the first minion bought each turn is copied to
   *  hand (`dupeUsedThisTurn` tracks the per-turn spend). `spellDoubleAlways` = every spell casts twice (Ancient
   *  Runes); `spellFirstDoubleEachTurn` = the first spell each turn casts twice (Spell Thesis, `spellFirstUsedThisTurn`
   *  tracks it). `minionCostOverride` = shop minion cost (Merchant's Mark). `slaughterFirstEachCombat` = Author's
   *  Hand's first-Slaughter doubler (fed into QuestCombatMods). */
  dupeFirstBuyEachTurn?: boolean;
  dupeUsedThisTurn?: boolean;
  /** The limited-time "rift" this run was created under, snapshotted from `activeRift()` at `createRun`
   *  so a saved/replayed run keeps its rules even after we flip the global switch off. `undefined`/`null` =
   *  no rift. See `RIFTS` in config.ts. */
  rift?: RiftId | null;
  /** The card SET this run was created under, snapshotted from `activeSet()` at `createRun` — the same
   *  "pin what actually happened" rule as `rift`, and load-bearing for a different reason: shop draws index
   *  into this set's pool, so a run resumed or replayed after the active set flips MUST keep drawing from
   *  the pool it was played under or every subsequent roll diverges. Read it via `poolOf(state)`, never
   *  `activeSet()`. Absent on saves written before sets existed → treated as `set1`. See `SETS` in content. */
  setId?: SetId;
  /** UNRANKED (owner 2026-12-02, R-UNRANKED-01): the QUEUE a lobby run was started from. `'unranked'` = the Unranked tab
   *  (no rank, no MMR); absent = Ranked (every lobby run before it). Pinned at creation like `rift` and `setId`; read
   *  through `lobbyQueueOf`. `trialId` names the Unranked trial it plays (`UNRANKED_TRIALS`). */
  queue?: 'ranked' | 'unranked';
  trialId?: string;
  /** `'freedom'` rift: the first minion bought each turn is free — set once that freebie is spent this
   *  turn, cleared at the start of the next turn. */
  freeBuyUsedThisTurn?: boolean;
  spellDoubleAlways?: boolean;
  /** Tier-7 ACCESS granted by a hero power or quest (owner ruling 2026-07-28) — the non-rift route to Tier 7.
   *  Read only through `hasTier7Access`. Fi's **Open Road** and Coran's **Summit Passage** are its first
   *  writers (2026-08-21); before them the flag was a seam nothing set. */
  tier7Access?: boolean;
  /** Fi's **First Pick**: the first shop MINION bought each turn is free. Shares the Freedom rift's
   *  `freeBuyUsedThisTurn` spend-marker, so owning both never grants two freebies in a turn. */
  questFreeFirstBuy?: boolean;
  /** Coran's **Gilded Shortcut**: how many copies a Gild needs (2). Read through `gildCopiesNeeded`. */
  gildCopies?: number;
  /** LOBBY MODE: the 8-seat elimination lobby this run is a seat in (the player is always `seats[0]`).
   *  Serializable by construction — opponent DRIVERS are rebuilt from `(kind, seed, heroId)` rather than stored,
   *  because they are closures and `RunState` is deep-cloned every dispatch. Absent for an ordinary run. */
  lobby?: import('./lobby/runLobby').RunLobby;
  /** The lobby round already settled. The end-combat button owns settling now, and resolving one round
   *  twice would charge every seat twice and re-resolve the other pairings. */
  lobbySettledRound?: number;
  spellFirstDoubleEachTurn?: boolean;
  /** Set 2 — Orivax (Spellweave): a MULTIPLIER on the turn's first spell (3 = casts 3 times). Permanent,
   *  run-wide. Separate from `spellFirstDoubleEachTurn` (Spell Thesis's ×2) so the two stack rather than
   *  clobber, and read gated on `spellsThisTurn === 0` so it stays side-effect-free in the UI's cast preview. */
  spellFirstMultEachTurn?: number;
  /** Orivax (Spellweave): the spells-this-turn count when it was PLAYED. Its multiplier applies while the
   *  count is still at this mark, so playing it mid-turn still multiplies your next spell. Reset each turn. */
  spellMultMark?: number;
  spellFirstUsedThisTurn?: boolean;
  /** Set 2 — Living Grimoire: the multiplier its charge applies to the FIRST spell of a turn (2 base, 3 golden).
   *  Absent/0 = discharged. Run-level rather than per-instance because `spellCasts` — which the UI also calls to
   *  PREVIEW a cast count — reads run state only. Spending it and re-arming it (3 Shouts) both live on the
   *  Grimoire's own hooks; `spellCasts` additionally requires a live Grimoire on board, so selling the source
   *  can't leave a free permanent charge behind. */
  grimoireMult?: number;
  minionCostOverride?: number;
  slaughterFirstEachCombat?: number;
  /** Attachment Issues (Mech capstone): every shop is guaranteed a Magnetic offer (`alwaysAttachmentShop`) and
   *  every Magnetic offer's price is set to `attachmentCost` Gold — both permanent once armed. */
  attachmentCost?: number;
  alwaysAttachmentShop?: boolean;
  /** Fried Circuits (Mech capstone): armed step + purchase counter — each minion bought buffs every Mech shop
   *  offer by `(stepAtk/stepHp) × buys` (escalating). */
  friedCircuitsStepAtk?: number;
  friedCircuitsStepHp?: number;
  friedCircuitsBuys?: number;
  /** Forsaken Will (Undead greater): armed — each spell cast grants your Undead aura +this Attack (folds into
   *  `undeadAttackBonus`, which applies in the shop AND combat). */
  forsakenWillAttack?: number;
  /** Transient: cardIds of the player minions that survived the LAST combat (from CombatResult). Read at the
   *  next shop start to fire a surviving Gravetwin's copied Echo. Reset each wave. */
  lastSurvivorCardIds?: string[];
  /** Recurring End-of-Turn effects granted by quests (Echoing Roar → re-fire leftmost Shout; The Hoard Wakes →
   *  conjure a random Shout minion). Fired every End of Turn for the rest of the run. Absent = none. */
  /** Bottomless Cellar / Rune of the Bottomless Cask: extra times your Dwarven ALES cast, run-wide. Stacks
   *  ADDITIVELY with Edward Keg-hands, who is a board presence rather than a run flag. */
  aleExtraCasts?: number;
  /** The Golden Ledger: every `per` Gold spent, your `tribe` gains +attack/+health. `tick` banks the remainder
   *  across turns, so a 4-Gold buy followed by a 1-Gold buy pays out exactly once. */
  questGoldTribeBuff?: { tribe: Tribe; per: number; attack: number; health: number; tick: number };
  /** War Council: the tribe whose Rallies and Slaughters trigger an extra time. */
  questTribeRallySlaughter?: Tribe;
  /** Recurrences with a TURN LIMIT (Rune of Quick Study: 2 turns). Kept beside the unlimited list rather
   *  than folded into it: every other recurrence is unbounded, and giving them all a counter would mean
   *  touching every read. Each entry ticks down at End of Turn and drops out at 0. */
  questRecurringLimited?: { effect: NonNullable<RunState['questRecurringEndOfTurn']>[number]; turnsLeft: number }[];
  questRecurringEndOfTurn?: ('triggerLeftmostShout' | 'grantRandomShout' | 'grantRandomAttachments' | 'buffMechsPerAttachment' | 'runeSpending' | 'runeAction' | 'triggerLeftmostEcho' | 'weldMoneyBotsEdgeMechs' | 'undeadPlayedAtk' | 'attachClingDrones' | 'recastFirstSpell' | 'grantAles' | 'grantAles3' | 'quickStudy' | 'copyFirstSpell' | 'grantRuby' | 'grantRuby2' | 'demonEatsRightmostShop' | 'grantFacetwright' | 'lassoing' | 'runeLapidary' | 'runeCrucibleChoir' | 'runeEldersVoice' | 'runeFiveBanners' | 'runeStrangeCaravan' | 'runeAncestralRoar' | 'ancientTimeWard' | 'ancientXeroxPairs' | 'ancientTradesUpgrade' | 'ancientRobinMaxGold' | 'ancientGorrEotCopy' | 'ancientAyseTime' | 'ancientDarahEotCopy' | 'ancientDrakkoEotShout' | 'ancientRayseEotRise' | 'ancientBatchBEot' | 'ancientPass2Eot' | 'ancientPeteElevate' | 'runePiggyBank')[];
  /** Bane's Existence: when set, your Banes' after-Battlecry Fodder/Imp buff ALSO grants all your Demons this
   *  much run-wide (a persistent tribe aura). Absent = Bane only buffs Fodder/Imps as printed. */
  baneBuffsDemons?: { attack: number; health: number };
  /** A pending Discover offer (3 card ids) — pick one to hand. */
  discover?: string[];
  /** Disco Dan's Setlist: the shop tier the CURRENTLY-open Discover's pick will be locked until (its
   *  `lockedUntilTier`). Set by `openDiscover` from the spec's `lockTier`, read + cleared when the pick
   *  resolves. Undefined for every normal Discover. */
  discoverLockTier?: number;
  /** The OPEN Discover hands its pick over GILDED (a golden Salvatore McKlusky). Set by `openDiscover` from
   *  the spec and consumed when the pick is taken — exactly the `discoverLockTier` lifecycle, so a queued
   *  mix of gilded and normal Discovers can't leak into each other. */
  discoverGolden?: boolean;
  /** The OPEN Discover hands its pick over locked until this much Gold has been spent this RUN (Brackus).
   *  Mirrors `discoverLockTier`'s lifecycle: set by `openDiscover` from the spec, consumed on take. */
  discoverLockGold?: number;
  /** Hourglass Reserve: the OPEN Discover hands its pick over locked until this WAVE. Mirrors `discoverLockTier`'s
   *  lifecycle: set by `openDiscover` from the spec, stamped onto the taken card, consumed on take. */
  discoverLockWave?: number;
  /** Funeral on Loan: the OPEN Discover hands its pick over BORROWED (play → trigger Echo + destroy). */
  discoverBorrowed?: boolean;
  /** Rune of the Second Path: the queued Discover's pick has its stats OVERWRITTEN to this line (20/20). */
  discoverSetStats?: { attack: number; health: number };
  /** Albus (Empowerment): the OPEN Discover REPLACES this Shop offer instead of granting to hand — the chosen
   *  card is what the targeted offer "turns into". Same one-shot lifecycle as `discoverLockTier`: set when the
   *  power opens the Discover, consumed by `takeDiscoverPick`, cleared with its siblings in the `discover` case.
   *  If the offer is gone by the time the pick lands (bought or rerolled behind a queued Discover), the pick
   *  falls back to the hand rather than vanishing. */
  discoverIntoShopUid?: string;
  /** DUOS-ONLY CARDS (R-DUOS-CARDS-05): the OPEN Discover's Duos rider (`DiscoverDuos`). Same one-shot lifecycle as
   *  `discoverLockTier`: set by `openDiscover` from the spec, consumed by `takeDiscoverPick`. */
  discoverDuos?: DiscoverDuos;
  /** Rune of the Summit: armed on purchase; `runeSummitTick` counts shops opened since, and every 2nd one
   *  opens a Tier 7 Discover. A COUNTER rather than a per-turn flag because the cadence is every-other-turn
   *  — `recurringEndOfTurn` fires every turn and could not express it. */
  /** How many COPIES of each rune-granted combat flag this run holds (Rune of Duplication). Absent/1 = a
   *  single copy. Threaded into combat via `questCombatMods.flagCopies` so a duplicated BOOLEAN rune fires
   *  its effect twice — amount-carrying flags instead accumulate their amount. See the `combatFlag` case. */
  flagCopies?: Record<string, number>;
  /** Veinstorm's banked grant: the Ruby stats every FUTURE tavern minion is stamped with when it is minted
   *  (owner 2026-08-06: "veinstorm is still a buff to every shop minion — every time i refresh the shop, it
   *  should have that buff"). Deliberately NOT an aura folded at read time: each offer gets a REAL per-offer
   *  `Ruby` buff at mint, so Ruby Transfer can steal it and nothing has to be un-double-counted anywhere. */
  veinstormRubies?: { atk: number; hp: number };
  runeSummit?: boolean;
  /** Rune of Contraband: first Ruby cast each turn → a random Ale; first Ale cast each turn → a Ruby. */
  runeContraband?: boolean;
  contrabandRubyUsed?: boolean;
  contrabandAleUsed?: boolean;
  /** Rune of Cadence: buying a minion arms a 1-Gold discount on the next Shop spell, and casting a Shop
   *  spell arms one on the next minion. The armed flags persist until spent (not turn-scoped). */
  runeCadence?: boolean;
  /** Armed as a NUMBER since the 2026-08-27 duplicate rulings (Gold off = copies held); `true` = 1 in older saves. */
  cadenceSpellOff?: number | boolean;
  cadenceMinionOff?: number | boolean;
  /** Rune of Gemscript: first Shop spell each turn → Ruby power +1/+1; first Ruby each turn → spell power +1/+1. */
  runeGemscript?: boolean;
  gemscriptSpellUsed?: boolean;
  gemscriptRubyUsed?: boolean;
  /** Decoy Sigil casts banked for the NEXT combat (each = one Training Dummy slot-filler). */
  pendingDecoys?: number;
  /** Weaken casts banked for the NEXT combat (each = one random enemy set to 1 Health at SoC). */
  pendingWeaken?: number;
  /** Overflowing Crypt (Set 3, 2026-10-23): Skeletons banked for the NEXT combat's Start of Combat (2 per cast).
   *  Rides `questMods.bankedSkeletons` (so a served snapshot carries it); spent in `settleCombat`. */
  pendingSkeletons?: number;
  /** The run's ONE free Runeforge re-roll is spent (owner 2026-07-31: rerolls are free, once per game). */
  runeforgeRerollUsed?: boolean;
  /** Rune of the Matriarch: Runebloom Matriarch's per-spell trigger fires twice. */
  runeMatriarch?: boolean;
  /** Rune of Slaying: kills banked toward the next every-6th dominant-type minion payout. */
  runeSlayingKills?: number;

  // ── Hero tallies (owner batch 2026-08-23). All three are RUN-LIFETIME totals accumulated at settle from
  // counts combat already produces, so no new combat counter exists for any of them. They are kept even while
  // the hero is not wielding the power: a Mimic/Void/Power Shifter run can adopt one of these powers mid-run,
  // and a tally that only started counting on adoption would print a number the player never earned — and,
  // worse, reset if they adopted a different power for a turn.
  /** Aevor (Tempest): enemies your minions have killed this run (`playerQuestTally.slaughter`, summed). Every
   *  15 raises the End-of-Turn grant by another +4/+4; below 15 the power does nothing at all. */
  tempestKills?: number;
  /** Gorun (Blade Mastery): friendly attacks made this run (`playerQuestTally.attack`, summed). Every 8 raises
   *  the per-attack Attack grant by another +3. Threaded INTO combat as the starting offset so the grant can
   *  step up mid-fight, then carried back. */
  bladeAttacks?: number;
  /** Cindara (Hoard): the banked improvement on her Whelps, above the 1/1 base. Each Avenge (4) adds +2/+2 and
   *  applies it RETROACTIVELY to every Whelp she already has out (owner ruling 2026-08-23), so two living
   *  Whelps are always the same size. Persists between combats — that is what makes it a hoard. */
  hoardWhelpBuff?: { attack: number; health: number };
  runeSummitTick?: number;

  /** Discovers queued behind the open one (`discover`). When a pick resolves, the next spec is shifted
   *  off and opened; `discover` only clears when this is empty. Fed by `queueDiscover` — e.g. a golden
   *  Black Belt Brian queues a 2nd spell Discover, Yazzus multiplies Help Wanted / Sprout, and a
   *  Drakko-doubled Brian queues one spell Discover per Battlecry fire. */
  discoverQueue?: DiscoverSpec[];
  /** A pending Choose One — a played card waiting for the player to pick an option. The options live on the
   *  card def (`CARD_INDEX[cardId].chooseOne`). `spell` marks a SPELL choose-one (its own thing, not a
   *  battlecry): the card is still in HAND and its chosen effect is cast (then consumed) on pick. `targetUid`
   *  is set for a *targeted* spell Choose One (Anomaly Reactor): the drag already picked the target minion, so
   *  the chosen option's effect is cast ON that target rather than untargeted. */
  chooseOne?: {
    uid: string; cardId: string; spell?: boolean; targetUid?: string;
    /** EQUIPMENT Choose One (Prismatic Pick): the prompt belongs to an Equipment, not a card, so `cardId` is
     *  the Equipment's id and there is no hand/board instance behind it. Set = resolve through
     *  `activateEquipment` instead of replaying a `play`. */
    equipmentId?: string;
    /** The warband slot the card was dropped into, captured at play time and replayed into the completing
     *  `play` once the branch is picked. Minion Choose Ones only — a spell takes no slot. */
    toIndex?: number;
  };
  /** TRANSIENT, single-dispatch scratch (never meaningful across actions, and nothing persists it): the branch
   *  the player just picked for `uid`, handed to the `play` case as it REPLAYS the deferred play. See the
   *  Choose One deferral in `reducer.ts` — a Choose One card commits nothing when you play it, so the pick is
   *  applied by re-running `play` from the top, which is what keeps every consequence (cards-played meter,
   *  summon buffs, Refrain's RNG roll, triples, the golden Discover) firing exactly once and in the same
   *  order it always did. */
  chooseOnePick?: { uid: string; index: number; targetUid?: string };
  /** TRANSIENT, single-dispatch scratch, the aimed Shout's twin of `chooseOnePick`: the pick handed to the `play` case as
   *  it REPLAYS a held play (R-TARGET-CANCEL-01). No `targetUid` = the turn ended on the aim (R-TARGET-07 picks). */
  aimPick?: { uid: string; targetUid?: string };
  /** An aim waiting on the player. A minion with a *targeted* Battlecry (`CardDef.target === 'friendly'`, e.g. Toxin
   *  Tender) is HELD IN HAND until the pick (`shoutAim`, R-TARGET-CANCEL-01), with nothing played yet, so `cancelChoice`
   *  sends it home. Resolved by `battlecryTarget`; a random legal pick if the turn ends first (R-TARGET-07). An aim with
   *  no `deferredPlay` comes from an older save: its play already committed, so it cannot be cancelled. `optionIndex`
   *  marks a deferred *targeted Choose One* (Runic Beetle) — the chosen option's effects resolve on the picked target. */
  pendingTarget?: { uid: string; cardId: string; optionIndex?: number;
    /** Common Ground: this pending aim belongs to a SPELL in HAND (not a board battlecry) whose FIRST target
     *  is already picked (`spellFirstUid`); the aim picker chooses the SECOND friendly minion, then the two are
     *  averaged and the spell (`uid` = its hand uid) is consumed. */
    spell?: boolean; spellFirstUid?: string;
    /** CHOOSE ONE, target step (owner ruling 2026-08-28: choose first, THEN target). The card has NOT been
     *  played yet — it is still in hand, nothing has resolved, and the play completes (spell cast / minion
     *  summoned + Battlecry) only once the target is picked. That is what makes a click-away cancel here a
     *  pure no-op instead of stranding a chosen-but-unplaced card. */
    deferredPlay?: boolean;
    /** With `deferredPlay`: an aimed Shout or a Mage-Pup's taught spell, whose pick replays the `play` through `aimPick`. */
    shoutAim?: boolean;
    /** The warband slot captured at play time, replayed into the completing `play` (minions only). */
    toIndex?: number };
  /** The most recent combat's result, for the UI to replay. Transient. */
  lastCombat?: CombatResult;
  /** BALANCE BOT (B1): the fully prepared combat side of a DEFERRED fight — set by `faceOmen { deferFight }`,
   *  consumed by `resolveCombat { fight }`. While set, the run is in `combat` with NO result yet: `settleCombat`
   *  and a bare `resolveCombat` refuse. Never set by ordinary play. */
  pendingCombatSide?: PreparedCombatSide;
  /** OPPONENT PINNING: the exact board fought each wave, keyed by wave number — the full served
   *  `BoardSnapshot`, or `null` when the procedural threat was used (no pool match). The opponent pick is
   *  already deterministic from `(seed, wave)` GIVEN the pool, so within a session/frozen pool a replay
   *  reproduces the same board; this pins the *identity* so a later rebuild stays faithful even if the shared
   *  pool changed (boards uploaded/pruned) — the groundwork server-side replay validation needs. Recorded at
   *  serve time; when a wave is already present here (a restored/replayed run), the reducer serves the pinned
   *  board instead of re-picking. Key presence = "decided"; absent = pick fresh. */
  servedBoards?: Record<number, BoardSnapshot | null>;
  // ── Set 2 rune batch, Basic neutral (owner 2026-11-12) ──
  /** Loyal Customer: minions bought since the rune was taken, modulo 4 (the next buy is free at 3). */
  loyalCustomerBuys?: number;
  /** Warm-Up: the side-wide LIFETIME Pummel tally (every friendly minion's landed damage), carried across fights. */
  runeWarmUpDealt?: number;
  // ── Set 2 rune batch, Epic tribal (owner 2026-11-12) ──
  /** Royal Treasury: Dwarves bought toward the next +1 max Gold (0..4; the run-long meter, never reset). */
  royalTreasuryTick?: number;
  /** Royal Treasury: the max Gold the rune has given this run (its badge prints it). */
  royalTreasuryGold?: number;
  /** Double Tap (Set 2 Epic, 2026-11-23): targeted spells cast from hand this wave, counted whether or not the rune is
   *  held (the first 3 each turn double). A new wave reads 0 (`doubleTapUsedThisTurn`), so it needs no reset. */
  doubleTapUsed?: { wave: number; n: number };
  /** Elder's Voice (owner rework 2026-11-21): the first Shout CARD played from hand this turn, recorded whether or not
   *  the rune is held (so a rune bought after the play still sees it) and cleared each turn. `body` is a snapshot of
   *  the played body (card id, gild, per-instance improvements); End of Turn uses the live body when `uid` is still
   *  on the board, else a stand-in built from the snapshot. */
  eldersVoiceShout?: { cardId: string; golden?: boolean; uid: string; body: BoardCard };
  /** LEGACY (Elder's Voice before 2026-11-21): the Start-of-Combat body uid + latch. No longer read; older saves may
   *  still carry them. */
  eldersVoiceUid?: string;
  eldersVoiceSeen?: boolean;
}

/** One Equipment the player currently holds, and which board bodies are granting it. */
export interface GrantedEquipment {
  equipmentId: string;
  /** Where the grant comes from. Absent = a BOARD minion (`sourceUids` are board uids). `'starform'` = the
   *  Starform SHOP OFFER (Star Destroyer, owner rule C 2026-09-13): `sourceUids` holds the token's offer uid, the
   *  entry is valid exactly while a Starform exists, and the rebuild / removal paths drop it when the token is
   *  gone (`syncStarDestroyer`). */
  sourceKind?: 'starform' | 'rune';
  /** `sourceKind: 'rune'` (owner batch 2026-10-07): the RUNE that owns this Equipment (`RunState.runeEquipment`).
   *  A rune-owned entry has no body — `sourceUids` is empty — and is held for the rest of the run. */
  sourceRuneId?: string;
  /** Which wording/params apply. A single Gilded source anywhere upgrades the whole entry (handoff rule). */
  version: 'plain' | 'gilded';
  /** EVERY source, tracked independently — duplicates collapse to one selector entry but each still gets its
   *  own re-equip beat, and source VALIDITY (has it survived?) is per-source. */
  sourceUids: string[];
  /** The wave it was granted on — diagnostic, and the tell for "granted this turn" vs "re-equipped". */
  grantedTurn: number;
  /** The CARD ids of every source (parallel to `sourceUids`, deduped) — Rune of Empty Hands prices an
   *  Equipment at 0 by the granting CARD, and the source body may already be sold this turn. */
  sourceCardIds?: string[];
  /** Has THIS Equipment's own once-per-turn charge been spent? Every Equipment carries its own (owner ruling
   *  2026-09-11); the Start-of-Turn rebuild starts every entry fresh. Spent only once the shared bonus pool is
   *  empty — see `equipment.ts`. */
  ownChargeSpent: boolean;
  /** Own charges spent BEYOND the first (Cascades: Tool Belt and Grand Architect give an Equipment more than one
   *  own charge a turn). Own charges used = (`ownChargeSpent` ? 1 : 0) + this; what is left is
   *  `equipmentOwnCapacity` minus that. Absent = 0. Reset with `ownChargeSpent`. */
  ownExtraUses?: number;
  /** How many times an Equip granted this entry: every Equip minion PLAYED adds one this turn, and the Start-of-Turn
   *  rebuild counts one per copy on the board (owner 2026-12-15, R-EQUIP-COPIES-01). Each grant is one own charge.
   *  Absent = 1 (a rune's or the Starform's Equipment, and an older save). */
  grants?: number;
  /** Was this Equipment ACTIVATED this turn (through the pool OR its own charge)? Rune of Amplification reads it
   *  at End of Turn — "Equipment you do not activate" — and the End-of-Turn expiry clears it. */
  usedThisTurn?: boolean;
}

/**
 * The player's Equipment for THIS turn. Charges (owner ruling 2026-09-11): every held Equipment has its OWN
 * once-per-turn charge (on its `GrantedEquipment` entry), and on top of that sits ONE shared bonus pool
 * (`bonusActivations − bonusSpent`) that any Equipment may draw from and that is spent FIRST. Swapping spends
 * nothing.
 */
export interface PlayerEquipmentState {
  available: GrantedEquipment[];
  /** What the slot is showing. Swapping changes only this. */
  selectedEquipmentId?: string;
  /** The last SUCCESSFULLY ACTIVATED Equipment (not merely viewed) — the rebuild restores it when its source
   *  survives. Deliberately survives the rebuild that clears `available`. */
  lastUsedEquipmentId?: string;
  /** The SHARED bonus pool granted this turn (Equipment Charger, …). Additive across sources; per-turn only. */
  bonusActivations: number;
  /** How much of that pool has been drawn. The pool remaining is derived (`equipmentPool`), never stored. */
  bonusSpent: number;
  /** Gold off the next activation. Additive, floored at 0 by `equipmentCostOf`, expires at End of Turn. */
  temporaryCostReduction: number;
  /** TUNE-UP (Cascades): Gold off the NEXT use of one Equipment, keyed by Equipment id. Additive, read by
   *  `equipmentCostOf`, spent by that Equipment's next activation (`spendEquipmentDiscount`), gone at the turn boundary. */
  nextUseDiscount?: Record<string, number>;
  /**
   * AMPLIFIED (owner design 2026-09-16) — per EQUIPMENT (keyed by id), the stack count (0 or 1: "Maximum 1 per
   * Equipment"). An Amplified Equipment TRIGGERS TWICE the next time it is activated, and the stack is consumed by
   * that activation. Written by Rune of Amplification (End of Turn: every Equipment you did not activate) and Rune
   * of the Grand Workshop (now + every Start of Turn: all of them). Deliberately SURVIVES the Start-of-Turn
   * rebuild (that is the whole point of Amplification: it is what carries over), pruned to the Equipment still
   * held after the rebuild. The UI paints the charge indicator BLUE while > 0 (`equipmentAmplifiedOf`).
   */
  amplified?: Record<string, number>;
  /**
   * CALIBRATION WRENCH (set 3 Neutrals, owner handoff 2026-09-18) — how many upcoming Equipment activations are
   * Amplified WHATEVER Equipment they turn out to be. The per-id `amplified` stack above cannot express "your next
   * activation" (the Wrench does not know what the player will press), so the Wrench banks a count here and the
   * activation spends one — for any Equipment but the Wrench itself, and only when its own stack did not already
   * Amplify it (nothing is wasted). Survives the Start-of-Turn rebuild exactly like `amplified`.
   */
  calibrationPending?: number;
}

/**
 * A prepared combat side, parked on the run between `faceOmen { deferFight }` and `resolveCombat { fight }`
 * (balance bot B1, 2026-09-15). Built by the reducer's `preparePlayerCombatSide` — the ONE builder the shipped
 * player fight uses — so a self-play seat fights with everything its owner's run would carry. Plain data
 * (survives the reducer's structuredClone); `fleeting*` / `twilightMult` are what the combat-entry tail needs
 * to rewind Fleeting Vigor's pre-baked surge into opening events.
 */
export interface PreparedCombatSide {
  board: BoardMinion[];
  state: CombatSideState;
  config: CombatConfig;
  /** RETIRED 2026-10-07 (Fleeting Vigor's surge is rewound inside `simulate` now). Optional so a run saved with a
   *  parked deferred side from before still loads; nothing reads them. */
  fleeting?: { attack: number; health: number } | null;
  fleetingCovered?: number;
  twilightMult?: number;
  /** VERSUS (owner 2026-10-26, R-VERSUS-HEALTH-01): the run's Health and Armor as it ended its turn. The resolver
   *  owns the pools, but a shop effect that raises one (Mend's "Set your Armor to 5") lives on the run, so the locked
   *  side reports them and the server honours a fresh report within the content's bounds (`versus/vitals.ts`). Stamped
   *  only on a Versus run's deferred side. */
  vitals?: { resolve: number; armor: number };
}

/**
 * DEV, the Scene Builder's Duos lobby (owner 2026-11-12: "scene builder duos mode needs to actually turn it into a
 * 'duos' lobby so i can test various combat interactions"). Rides `faceOmen` on a SANDBOX Duos run only (refused
 * everywhere else): the fight becomes the real tag-team fight, one `simulate()` with a reserve on each side.
 */
export interface SandboxDuosFight {
  /** The placeholder teammate's prepared side (their own `faceOmen { deferFight }`). */
  mate: PreparedCombatSide;
  /** The other team's SECOND board (the teammate run's opponent for this wave). Absent or null = they have no reserve. */
  foeMate?: BoardSnapshot | null;
  /** Whose board fights first for my team. An empty first board hands straight over, as in a match. */
  first?: 'me' | 'mate';
}

/** The landing payload of a deferred fight — see `Action` `resolveCombat`. */
export interface DeferredFight {
  /** The authoritative result from THIS seat's perspective (`player` = this run). */
  result: CombatResult;
  /** Resolve+Armor the lobby charged this seat for the fight (already round-capped). Armor absorbs first. */
  damageTaken: number;
}

export type Action =
  /** THE DISPLAY-ONLY COMBAT PREVIEWS. Each payload is the replay's ABSOLUTE fold over the events played so
   *  far, never a delta — see the block comment on their reducer cases for why an accumulate cannot survive
   *  a Skip, a seek or a mid-fight Save & Quit. Zero clears the preview. */
  /** Combat replay: total escalation an escalating spell (Front to Back) has earned so far this fight. */
  | { type: 'combatEscalationPreview'; attack: number; health: number }
  /** Combat replay: total spell power gained so far this fight. */
  | { type: 'combatSpellPowerPreview'; attack: number; health: number }
  /** Combat replay: Shop Spells resolved so far this fight (Yirin's Attunement). */
  | { type: 'combatSpellCastPreview'; count: number }
  /** Combat replay: friendly deaths so far this fight (Cindara's Hoard). */
  | { type: 'combatFriendlyDeathPreview'; count: number }
  /** Combat replay: Blade Mastery attacks so far this fight (Gorun). */
  | { type: 'combatBladeAttackPreview'; count: number }
  /** Combat replay: Squirl Scout's run-wide snowball grown so far this fight (R-TEXT-11). */
  | { type: 'combatScoutPreview'; amount: number; conductor?: number; conductorEnemy?: number; orchestral?: number; orchestralEnemy?: number }
  | { type: 'buy'; uid: string }
  /** Recruit your hero's HENCHMAN for its current (decayed) cost — once per run. See `henchmanCostOf`. */
  | { type: 'buyHenchman' }
  | { type: 'play'; uid: string; toIndex?: number; targetUid?: string }
  | { type: 'sell'; uid: string }
  /** VERSUS DUOS (R-DUOS-PASS-01): give a hand or board card to your teammate for 1 Gold (`duosPass.ts`). */
  | { type: 'passCard'; uid: string }
  /** VERSUS DUOS: a teammate's pass arrives (from the server): `from` its seat, `seq` its order there. Lands in the
   *  hand; a FULL hand refuses it ("Pass is refused if hand is full"). A key is answered once. Accepted in any phase. */
  | { type: 'receivePass'; from: string; seq: number; card: BoardCard }
  /** VERSUS DUOS: the teammate's full hand refused my pass `seq`: the card and its 1 Gold come back, once. */
  | { type: 'passRefunded'; seq: number }
  /** VERSUS DUOS (R-DUOS-PASS-RESTORE-EFFECT-01): a reload's replay of MY effect pass. The teammate already holds the
   *  minion, so it leaves my board or Shop again; a hero power's pass pays its `paid` and spends the `power` slot. A
   *  minion that is not here (it only existed in the dropped actions) changes nothing. Accepted in any phase. */
  | { type: 'restoreEffectPass'; uid: string; cardId: string; via: 'spell' | 'sale'; power?: 0 | 1; paid?: number; /** A Magic Hat copy (R-DUOS-MAGICIAN-01): nothing leaves; the copy counts against the turn's cap again. */ hat?: true; /** Cindy's Golden Gratitude (R-DUOS-CINDY-01): `arm` = Cindy's own arm row, `pay` = the copy a teammate's buy sent. */ gratitude?: 'arm' | 'pay' }
  /** DUOS-ONLY CARDS (R-DUOS-CARDS-05): what this run last saw of the teammate's board, as minions per tribe of THEIR
   *  run (`mateTribeCounts`). Fed by the client from the teammate's live frame whenever it changes while a card that
   *  reads it is held (Matchmaker); recorded, so a replay reproduces the Shout's pick. Accepted in any phase. */
  | { type: 'noteMateTribes'; tribes: Partial<Record<Tribe, number>> }
  | { type: 'roll' }
  | { type: 'freeze' }
  | { type: 'upgrade' }
  | { type: 'reposition'; uid: string; toIndex: number }
  | { type: 'reorderShop'; uid: string; toIndex: number }
  | { type: 'reorderHand'; uid: string; toIndex: number }
  | { type: 'heroPower'; uid?: string; commission?: CommissionKind; flashPick?: 'first' | 'last'; slot?: number } // uid omitted for untargeted powers (Nadja's Mana Font); `commission` carries Cassen's chosen option; `slot` picks WHICH wielded power fires (Void holds two — 0 = the main button, 1 = the second)
  | { type: 'pickPower'; index: number } // power Discover (Mimic every turn / Void turn 4): adopt the offered hero's power
  | { type: 'discover'; index: number }
  | { type: 'buyQuest'; index: number } // quest shop (waves 4/8/12): "buy" the offered quest at `index` for 0 Gold
  | { type: 'buyRune'; index: number } // Runeforge: buy the offered rune at `index` for its Gold cost
  | { type: 'skipRuneforge' } // Runeforge: leave without buying (closes the forge)
  | { type: 'rerollRuneforge' } // Runeforge: re-roll the offered runes — free, once per game
  | { type: 'chooseOne'; index: number }
  /** Click away from a Choose One (the option prompt OR its target step) — the card returns to hand exactly
   *  as it was: no effects, no Gold moved, no triggers fired, no RNG drawn. It is a real ACTION rather than a
   *  UI-only dismiss so a recording replays the abandoned play the same way the player lived it. Only ever
   *  cancels a DEFERRED Choose One; an ordinary battlecry aim (Toxin Tender, already on the board) is
   *  untouched by it. */
  | { type: 'cancelChoice' }
  | { type: 'battlecryTarget'; targetUid: string }
  /** Resolve the body that landed and is now dying (`pendingDeath`) — its Echo, its departure, its Rise. The
   *  UI dispatches this after the landing has been on screen long enough to read. It is a real ACTION, not a
   *  UI-only tick, so a recording replays the two steps the way the player lived them; and because every other
   *  action resolves the same pending death first, dispatching it late (or never) cannot change the outcome. */
  | { type: 'resolveShopDeath' }
  /** Swap which Equipment the second slot shows. Free: no Gold, no activation, no exhaustion change. */
  | { type: 'selectEquipment'; equipmentId: string }
  /** Activate the SELECTED Equipment. ATOMIC (owner ruling 2026-08-28) — validate, pay, spend one shared
   *  allowance and resolve every trigger in one action, exactly as every hero power does. `targetUid` is
   *  required for a targeting Equipment; cancelling never dispatches this at all. */
  | { type: 'activateEquipment'; targetUid?: string; /** The SECOND aim of a two-aim Equipment (`secondTarget`; none since 2026-11-30). */ targetUid2?: string; /** The turn clock's reading (seconds LEFT) at activation — a
   *  clock-window Equipment (Thymepiece) anchors its window to it. The store fills it from `turnClock.get()`;
   *  absent (a test, an old recording) = the window runs to the end of the turn. */ clockSeconds?: number }
  /** A clock-window sell bonus (Thymepiece) ran out: the UI's clock tick dispatches this ONCE when `turnClock`
   *  crosses `sellBonusWindow.untilClock`. A real ACTION so a recording replays the expiry where the player
   *  lived it, and so the reducer never reads a clock. A no-op when no window is open. */
  | { type: 'sellWindowExpired' }
  /** The recruit clock reached 0:00: the UI's tick dispatches this ONCE as it lands on 0. A real ACTION so a
   *  recording replays the lock where the player lived it and the reducer never reads a clock. Locks the Shop's
   *  player actions until the turn flips (`shopClock.ts`). Never dispatched by an untimed run (tutorial, God
   *  sandbox, Practice's unlimited time). */
  | { type: 'shopClockExpired' }
  | { type: 'closeScout' } // Farseer's Report: dismiss the scout reveal
  /** End the turn. `deferFight` (balance bot B1): end the turn and prepare the full combat side, but resolve NO
   *  fight — the self-play lobby simulates the pair once and lands the result via `resolveCombat { fight }`. */
  | { type: 'faceOmen'; deferFight?: true; sandboxDuos?: SandboxDuosFight }
  | { type: 'settleCombat' }
  /** Leave combat. `fight` lands a DEFERRED fight's result (this seat's perspective) + the damage the lobby
   *  charged it, then settles and advances exactly as a bare `resolveCombat` does. */
  | { type: 'resolveCombat'; fight?: DeferredFight }
  /** VERSUS: land the server's fight on a deferred run (`faceOmen { deferFight }`) without settling it, so the
   *  ordinary replay → `settleCombat` → `resolveCombat` flow finishes it. `damageTaken` is always 0 in Versus. */
  | { type: 'landCombat'; fight: DeferredFight }
  /** DEV Scene Builder only — drop a quest (optionally already completed) or a rune straight into the run so
   *  its interactions can be tested without playing to the turn that offers it. Routed through the SAME
   *  reward engine a real buy/completion uses; see the reducer case. */
  | { type: 'devGrant'; kind: 'quest' | 'rune'; id: string; completed?: boolean }
  /** GOD MODE (owner 2026-10-08): put any card in the shop (any tier). Refused unless `run.godMode`. */
  | { type: 'godPrint'; cardId: string }
  /** GOD MODE (owner 2026-10-08): take any rune / epic rune free. Refused unless `run.godMode`. */
  | { type: 'godGrantRune'; runeId: string }
  /** DEV Scene Builder only: open a real Runeforge (Basic or Epic) on the current turn, rolled by the run's own forge logic. */
  | { type: 'devOpenRuneforge'; epic: boolean }
  /** DEV builds only (owner 2026-12-27): fill Fable's Quest now, or evolve him, into `adventure`'s legend when one is named. */
  | { type: 'devFableQuest'; adventure?: string }
  | { type: 'devCoreAwaken'; awakening?: string }
  /** ANCIENTS: lock in an offered Ancient (the awakening Discover). */
  | { type: 'pickAncient'; id: AncientId }
  /** ANCIENTS, DEV Scene Builder only: set the meter's points filled (full awakens it). */
  | { type: 'ancientSetMeter'; points: number };

/** The automatic combat-flow transitions — they fire ~once per round regardless of how the player
 *  builds, so they're excluded from the "actions per round" stat (which measures player decisions). */
const COMBAT_FLOW_ACTIONS = new Set<Action['type']>(['faceOmen', 'settleCombat', 'resolveCombat', 'landCombat']);
/** Is this a player-initiated decision (buy / sell / play / roll / freeze / tier-up / reposition /
 *  discover / choose / hero power / targeting) vs. an automatic combat-flow transition? Basis for APT. */
export const isPlayerAction = (a: Action): boolean => !COMBAT_FLOW_ACTIONS.has(a.type);

/** A run's W–L record over the SCORED rounds only (A1). The first `CONFIG.calibrationRounds` rounds are
 *  calibration and don't count; draws are excluded from both wins and losses. `history[i]` is round i+1's
 *  result, so scored results = `history.slice(calibrationRounds)`. */
/** The hero's henchman offer for this run, priced with the accrued win/loss decay — or null when the hero has
 *  no henchman authored yet (most heroes today) or it was already recruited (once per run). */
export function henchmanOffer(state: RunState): { cardId: string; cost: number } | null {
  // ── THE ARCHIVE GATE (owner ruling 2026-08-28: "henchmen are not in the game and are extremely WIP /
  // being removed for now") ────────────────────────────────────────────────────────────────────────────
  // The single producer of a henchman offer. `buyHenchman` (reducer.ts) refuses without one and the
  // StatusBar chip renders only when this is non-null, so this line takes the whole system out of play
  // while `HENCHMEN` and every hero's `henchman` link stay resolvable. See `HENCHMEN_ARCHIVED` (config.ts).
  if (HENCHMEN_ARCHIVED) return null;
  const h = getHero(state.heroId).henchman;
  if (!h || state.henchmanBought) return null;
  return { cardId: h.cardId, cost: Math.max(0, h.cost - (state.henchmanDiscount ?? 0)) };
}

/**
 * The hand's capacity RIGHT NOW.
 *
 * Normally `CONFIG.handMax` (10). While the RUNEFORGE IS OPEN it rises to `CONFIG.handMaxRuneTurn` (20), so a
 * rune's rewards can all land even on a full hand (owner ruling 2026-08-04: "at the start of rune turns the
 * player should be allowed to have up to 20 cards only one time — if they have a full hand and choose Edward
 * Keg Hands, they should get the Ales and Edward").
 *
 * Keyed on the forge being OPEN rather than on a flag with its own lifecycle, which is what makes it
 * naturally once-per-rune-turn: `buyRune` applies the reward (and Rune of Duplication's second application)
 * while the offer is still set, and only then calls `closeRuneforge`. Nothing has to remember to clear it,
 * and the raised cap cannot leak into an ordinary shop turn.
 *
 * The extra cards are KEPT afterwards — the normal cap only governs ADDING, so nothing is discarded when the
 * forge closes; you simply can't grow past 10 again until you play down.
 */
export function handCap(state: Pick<RunState, 'runeforgeOffer'>): number {
  return state.runeforgeOffer ? CONFIG.handMaxRuneTurn : CONFIG.handMax;
}

/**
 * May a RUNE-sourced card grant push the hand past its cap right now? Only WHILE a rune is being acquired.
 *
 * Owner rulings: 2026-10-20 (R-HAND-RUNE-TURN-01) "the extending of the hand past 10 cards should only happen on
 * turns where a rune is acquired, not from rune sources on every turn", narrowed 2026-10-21 (same rule)
 * "whole turn shouldnt count, only the moment when rune is selected/rewards granted". So the window is the
 * acquisition itself: the Runeforge pick (or a rune granted by a reward, or the DEV / God Mode grant) and that
 * rune's own on-acquire reward resolution, wrapped in `withRuneAcquisition`. Later rune grants on the same turn
 * (End of Turn drips, triggers, combat) respect the normal cap like every other grant. Quest reward grants are
 * untouched (they keep their own never-dropped overflow), and cards already past the cap are kept.
 *
 * A synchronous scope marker, not run state: it is set and cleared around one call, so nothing is saved, nothing
 * replays it, and an old save's retired `runeAcquiredWave` field is simply ignored.
 */
let runeAcquisitionDepth = 0;
export function runeGrantOverflow(): boolean {
  return runeAcquisitionDepth > 0;
}

/** Run `fn` as "a rune is being acquired" (see `runeGrantOverflow`): wrap the rune's reward application, and nothing
 *  after it. Re-entrant (a rune whose reward grants another rune nests) and exception-safe. */
export function withRuneAcquisition<T>(fn: () => T): T {
  runeAcquisitionDepth++;
  try {
    return fn();
  } finally {
    runeAcquisitionDepth--;
  }
}

/**
 * Hand slots RESERVED for Discover picks that are open or queued but not yet chosen.
 *
 * A Discover is a card the player is actively being asked to choose; a passive grant that fills the last
 * slot in the meantime silently destroys that choice. Owner ruling 2026-08-04: "Spell Warden's duplicated
 * spell should have lower priority than a card discovered — if the player has a golden Spell Warden and 10
 * cards in hand and their 2nd spell is a Discover, the discovered card takes precedence."
 *
 * Counts the OPEN prompt plus everything still queued behind it, so a chain of Discovers each keeps a slot.
 */
export function reservedHandSlots(state: Pick<RunState, 'discover' | 'discoverQueue'>): number {
  return (state.discover ? 1 : 0) + (state.discoverQueue?.length ?? 0);
}

export function runRecord(state: RunState): { wins: number; losses: number; draws: number } {
  let wins = 0, losses = 0, draws = 0;
  for (const r of state.history.slice(CONFIG.calibrationRounds)) {
    if (r === 'win') wins++;
    else if (r === 'lose') losses++;
    else draws++;
  }
  return { wins, losses, draws };
}

/** Whether a given round (1-based wave) is a calibration round — the opening rounds that don't count
 *  toward the record (they still cost Resolve + run the economy). */
export function isCalibrationRound(wave: number): boolean {
  return wave <= CONFIG.calibrationRounds;
}

/** How a run graded against its par (A2). Par is the win condition: covering it is a win even if you
 *  then fell before the final round. `covered` = met the line exactly, `exceeded` = beat it, `flawless`
 *  = won every scored round. Falling short is a loss: `failed` = under par *and* died (Resolve 0) before
 *  finishing the course, `missed` = under par but survived to the end. `delta` = scored wins − line. */
export type LineStatus = 'flawless' | 'exceeded' | 'covered' | 'missed' | 'failed';
export function lineResult(state: RunState): { line: number; wins: number; delta: number; status: LineStatus } {
  const { wins } = runRecord(state);
  const line = state.line;
  const delta = wins - line;
  const scoredRounds = CONFIG.courseRounds - CONFIG.calibrationRounds;
  let status: LineStatus;
  if (wins >= scoredRounds) status = 'flawless';
  else if (wins > line) status = 'exceeded';
  else if (wins >= line) status = 'covered';
  // Under par — a loss. Distinguish dying early (`failed`) from surviving the course short (`missed`).
  else status = state.phase === 'gameover' ? 'failed' : 'missed';
  return { line, wins, delta, status };
}

/** Did the run cover its par? `covered` / `exceeded` / `flawless` are wins; `missed` / `failed` are losses.
 *  The single source of truth for "was this run a win" across the end screen, Career, and build tags. */
export const metLine = (status: LineStatus): boolean =>
  status === 'covered' || status === 'exceeded' || status === 'flawless';

/** Create a fresh run from a seed. Deterministic: same seed → same opening. `line` is the run's par (the
 *  rating system passes the player's rating-derived Line; defaults to CONFIG.defaultLine so callers that
 *  don't track rating — tests, tools, the boot throwaway — keep the historic mid-tier Line 9). */
/**
 * `setId` overrides which card SET the run is pinned to. It defaults to the live place this seed rolls (`liveSetFor`),
 * which is what every real run uses — the override exists so the DEV Scene Builder can play an unreleased,
 * `enabled: false` set (set 2 in development) WITHOUT flipping the global switch and moving real players onto
 * it. Pinned exactly like the default: once set here, everything downstream reads `RunState.setId` through
 * `poolOf(state)`, so a sandbox set-2 run never touches set 1's pool or seeds.
 */


export function createRun(seed: number, heroId: string = DEFAULT_HERO_ID, mode: RunMode = 'ascent', line: number = CONFIG.defaultLine, setId: SetId = liveSetFor(seed), tribesOverride?: readonly Tribe[], opts?: { duos?: boolean; rift?: RiftId | null }): RunState {
  // Draw the run's active tribes from the PINNED set's roster (set 1's five, set 2's Kobolds) — never the
  // global list, so a set-2 tribe can't leak into a set-1 run and vice-versa. `tribesOverride` (a Practice game
  // with picked tribes, `practiceRunTribes`) replaces the roll outright; the roll has its own RNG stream, so
  // skipping it moves no other seed.
  const tribes = tribesOverride && tribesOverride.length > 0 ? [...tribesOverride] : runTribesForSeed(seed, setId);
  // The hero's Resolve is the run's starting (and max) HP; Armor is extra effective HP layered on top.
  const hero = getHero(heroId);
  const startResolve = hero.resolve;
  // Pin the rift ONCE and derive from that same value, so the Armor bonus and `state.rift` can never
  // disagree (calling activeRift() twice would also read the registry twice).
  // Rifts are OPT-IN as of the mode picker: only a RIFT run adopts the active rift, so a plain Ascent
  // (or Practice) climb is unmodified. Still pinned at creation, so a saved/replayed rift run keeps its
  // rules after the global switch flips off.
  // An UNRANKED TRIAL (R-UNRANKED-01) names its own rift (`opts.rift`), pinned the same way.
  const pinnedRift = opts?.rift !== undefined ? opts.rift : mode === 'rift' ? (activeRift()?.id ?? null) : null;
  const riftArmor = riftBonusArmor(pinnedRift as RiftId | null, mode); // Summit: +10 to every hero (never in Versus)
  const state: RunState = {
    seed,
    mode,
    wave: 1,
    history: [],
    line,
    phase: 'recruit',
    embers: CONFIG.startEmbers,
    maxEmbers: CONFIG.startEmbers,
    resolve: startResolve,
    maxResolve: startResolve,
    armor: hero.armor + riftArmor,
    maxArmor: hero.armor + riftArmor,
    tier: 1,
    upgradeCost: CONFIG.upgradeCost[2] ?? 5,
    frozen: false,
    shop: [],
    spell: null,
    spellsCast: 0,
    spellsThisTurn: 0,
    deathrattlesTriggered: 0,
    triplesMade: 0,
    goldSpent: 0,
    runDamage: {},
    runProcs: {},
    combatSettled: false,
    freeRolls: 0,
    frontToBackBonus: 0,
    frontToBackBonusH: 0,
    undeadAttackBonus: 0,
    undeadHealthBonus: 0,
    undeadBuyAtk: 0,
    beastBuyAtk: 0,
    beastBuyHp: 0,
    magneticBuyAtk: 0,
    magneticBuyHp: 0,
    spellBonus: { attack: 0, health: 0 },
    tavernBuyBonus: { atk: 0, hp: 0 },
    drakkoBuys: 0,
    cassenKills: 0,
    keshiTierPoints: 0,
    turnStartPower: 0,
    servedBoards: {},
    spellCostMod: 0,
    hand: [],
    board: [],
    activeQuests: [],
    heroId,
    heroReady: true,
    heroPowerSpent: false,
    threat: selectThreat(1, makeRng(mixSeed(seed, 1, TAG.THREAT))),
    tribes,
    rngCursor: mixSeed(seed, 0, TAG.SHOP),
    // A DUOS seat's run (R-DUOS-CARDS-01) stocks the Duos cards too, so its opening Shop can already offer one.
    pool: stockPool(tribes, (opts?.duos ? duosPoolFor(setId) : poolFor(setId)).buyable),
    ...(opts?.duos ? { duos: { outbox: [], received: [], refused: [] } } : {}),
    uidSeq: 0,
    pendingTavern: [],
    cardBuffs: {},
    fodderEatenSeq: 0,
    shopEatenSeq: 0,
    starformFxSeq: 0,
    recruitBuffFx: [],
    recruitFxSeq: 0,
    aleGranted: [],
    aleGrantSeq: 0,
    karwindFlashSeq: 0,
    rift: pinnedRift, // pin the live rift so replays keep it after the switch flips off
    setId, // …and the card set (defaults to the live one) — for the same reason (see RunState.setId)
  };
  rollShop(state);
  // Croupier Ayse: the OPENING shop rolls for Enchanted marks like every later one (owner change 2026-08-22).
  // `createRun` fills the first shop directly rather than through the reducer's `refreshTavern`, so before
  // this the very first shop was guaranteed plain — the one fill her power could never touch.
  rollCiaEnchants(state);
  // Guardian (Runeguard): book the Epic Runeforge for turn 8 — advanceCombat's start-of-turn sequencing opens
  // it (behind any quest offer). Cleared once it fires. A fresh run holds no other booking, so this is the
  // plain write; a booking made LATER (Rune of the Epic Forge, an adopted power) goes through the reducer's
  // `bookEpicForge`, which counts a second forge for the same turn instead of overwriting this one.
  if (hero.power.kind === 'epicRuneforge') { state.epicForgeWave = 8; state.heroEpicForgeBooked = true; } // hero forge, one turn ahead of the system's 9
  // Croupier Ayse (Lucky Seat): queue the OPENING suit so her power button has art from turn 1 and the player
  // can see what the first payout will be. Seeded off the run's own cursor like every other pick.
  if (hero.power.kind === 'luckySeat') {
    const rng = makeRng(state.rngCursor);
    state.ciaSuit = (['hearts', 'spades', 'diamonds', 'clubs'] as const)[rng.int(4)];
    state.rngCursor = rng.state();
  }
  // Yirin (Reflector): the run opens holding one. Keyed off the POWER KIND rather than the hero id — Yirin's
  // id is `rohan` (stable for saves), so an id check here would read as a bug to the next person.
  if (hero.power.kind === 'startingReflector') {
    const def = CARD_INDEX['n2_reflector'];
    if (def && state.hand.length < handCap(state)) {
      state.hand.push({
        uid: `b${state.uidSeq++}`,
        cardId: def.id,
        tribe: def.tribe,
        attack: def.attack,
        health: def.health,
        keywords: [...def.keywords],
        golden: false,
      });
    }
  }
  if (hero.power.kind === 'tagalong') { // The Storyteller: Fable on the board, and turn 1's choice of adventure
    grantHeroMinion(state, 'pip');
    if (state.mode !== 'tutorial') openStoryOffer(state);
  }
  if (hero.power.kind === 'feedCore') { // Nexus: the Core on the board, and a Shard in the first Shop
    grantHeroMinion(state, 'nexuscore', { core: newCore() });
    state.nexus = { wave: 0, offered: 0 };
    rollShardOffer(state, () => undefined); // the first Shop was rolled before she had a Core
  }
  if (heroId === 'chaos') {
    const def = CARD_INDEX['symbioticattachment'];
    if (def && state.hand.length < handCap(state)) {
      state.hand.push({
        uid: `b${state.uidSeq++}`,
        cardId: 'symbioticattachment',
        tribe: def.tribe,
        attack: def.attack,
        health: def.health,
        keywords: [...def.keywords],
        golden: false,
      });
    }
  }
  // Fi & Coran (heroQuest): the run OPENS on their two-option quest Discover. It has to be minted here rather
  // than in `advanceCombat`'s turn setup — turn 1 never passes through a turn advance, so the wave-1 branch of
  // `questOfferPlan` would otherwise never be reached. The offer sits in `questOffer` exactly like a turn-5
  // one, so it inherits the modal guard, the picker UI and `buyQuest` with no new plumbing.
  // MIMIC: "at the start of EVERY turn" includes turn 1, and turn 1 never passes through a turn advance —
  // the same lesson Fi/Coran's quest Discover learned — so the first power offer is minted here.
  if (hero.power.kind === 'mimic' && state.mode !== 'tutorial') {
    const rng = makeRng(state.rngCursor);
    const pool = powerDiscoverPool('mimic', [], tribes);
    const heroIds: string[] = [];
    while (heroIds.length < 2 && pool.length > 0) heroIds.push(pool.splice(rng.int(pool.length), 1)[0]!);
    state.rngCursor = rng.state();
    if (heroIds.length > 0) state.powerOffer = { heroIds, slot: 'mimic' };
  }
  if (hero.power.kind === 'heroQuest' && state.mode !== 'tutorial') {
    const plan = questOfferPlan(state);
    const offer = plan ? generateQuestOffer(state, plan) : [];
    if (offer.length > 0) state.questOffer = offer;
  }
  // Disco Dan's Setlist: turn 1 opens three sequential Discovers — Tier 6 first, then Tier 4, then Tier 2 —
  // each pick locked in hand until you reach that shop tier. queueDiscover opens the first and stacks the
  // rest behind it (drained one at a time as each resolves).
  if (heroId === 'discodan') {
    for (const tier of [6, 4, 2]) {
      queueDiscover(state, { kind: 'minion', tier, exactTier: tier, lockTier: tier });
    }
    // Turn 1 is a pure Setlist (the reducer refuses every shop action on it), so he opens on 0 Gold rather
    // than 3 he can never spend (owner 2026-10-13). ONLY this turn's Gold: `maxEmbers` keeps the normal
    // curve, so the turn-2 refill pays him exactly what every other hero gets.
    state.embers = 0;
  }
  // Brackus's Summit: one Tier 7 Discover at run start, locked in hand until 65 Gold has been spent this
  // run. `exactTier: 7` is a FIXED-tier Discover, so it is honoured with no rift active — that back door is
  // the whole point of the card (Tier 7 is otherwise unreachable outside a rift).
  if (heroId === 'brackus') {
    queueDiscover(state, { kind: 'minion', tier: 7, exactTier: 7, lockGold: SUMMIT_LOCK_GOLD });
  }
  return state;
}

/** Serialize for save-and-continue / shareable seeds (handoff C.9). */
export function serialize(state: RunState): string {
  return JSON.stringify(state);
}

/**
 * `opts.turnRemaining` is the recruit clock's reading the save was written with (the store's `turnRemaining`,
 * seconds left). A Continue mid-Thymepiece-window compares it to the window's `untilClock`: still ahead of it
 * → the window resumes for the seconds it had left; at or past it → the window is gone (the expiry action
 * could not have been dispatched while the game was closed). Omitted (a scenario, a bug capsule, a save from
 * combat) → the window is left as saved: the turn flip / combat entry clear it anyway.
 */
export function deserialize(json: string, opts: { turnRemaining?: number } = {}): RunState {
  const parsed = JSON.parse(json) as RunState & { pendingSpellDiscovers?: number; bonusTurnSeconds?: number; bonusTurnSecondsNextTurn?: number };
  // LEGACY CARD IDS: a save written under an id that has since been folded into another card (`n3_yazzus` →
  // `yazzus`, 2026-09-16) is rewritten to the CURRENT id everywhere a `cardId` appears — board, hand, shop, the
  // served / recorded boards, history — so id-keyed engine reads (`c.cardId === 'yazzus'`) see a resumed run
  // exactly as a fresh one. `CARD_INDEX` also aliases the old id, so anything missed here still resolves.
  healLegacyCardIds(parsed);
  // Heal-by-construction (review 2026-07-03): merge the save over a freshly-created run for the SAME
  // seed/hero/mode, so every field added since the save was written gets its fresh-run zero value
  // automatically. The old hand-maintained ??=-list drifted — it healed `pool`/`line`/`armor` but missed
  // `history`, `tavernBuyBonus`, `spellCostMod`, `freeRolls`, … so an old save crashed the HUD or
  // NaN-corrupted Gold on first touch. Every field the save DOES carry wins the merge; keys the state
  // no longer declares just linger harmlessly.
  const defaults = createRun(parsed.seed ?? 1, parsed.heroId, parsed.mode);
  const state: RunState & { pendingSpellDiscovers?: number } = { ...defaults, ...parsed };
  // Fields whose heal is deliberately NOT the fresh-run default:
  state.armor = parsed.armor ?? 0; // Armor shipped later — a pre-Armor in-progress run gets none, not the hero's
  state.maxArmor = parsed.maxArmor ?? 0;
  // The SET is healed to `set1`, NOT to the fresh-run default — `createRun` pins whatever set is live right
  // now, so the `{...defaults, ...parsed}` merge would silently re-home a pre-sets save onto set 2 the day
  // set 2 goes live, and every subsequent shop roll would draw from a pool that run never played. Any save
  // written before sets existed was played on set 1, by definition.
  state.setId = parsed.setId ?? 'set1';
  // pre-pool saves: stock for the run's own tribes, from the set the run is pinned to (not the live one)
  if (!parsed.pool) state.pool = stockPool(state.tribes, (state.duos ? duosPoolFor(state.setId ?? 'set1') : poolFor(state.setId ?? 'set1')).buyable);
  // createRun seeds hero run-START Discovers into the defaults skeleton (Disco Dan's Setlist opens a Tier 6
  // Discover + queues Tier 4 / Tier 2 behind it). Those are a fresh-run ACTION, not a field default — but
  // JSON.stringify drops `undefined`, so a save that already resolved them omits the `discover` /
  // `discoverLockTier` keys and the `{...defaults, ...parsed}` merge leaks the fresh Tier 6 offer straight back
  // in — re-Discovering on every reload (owner bug 2026-07-13). Force the SAVED values (absent → cleared), so a
  // resumed run keeps exactly the Discover state it was saved with. (The pendingSpellDiscovers heal below then
  // re-appends to whatever queue the save actually had.)
  state.discover = parsed.discover;
  state.discoverLockTier = parsed.discoverLockTier;
  state.discoverQueue = parsed.discoverQueue;
  // The REST of the open-Discover's one-shot family rides the same lifecycle and leaks the same way (Doc Bot
  // nightly, seed 62931 · Brackus, red every night 2026-08-28 → 2026-09-11): Brackus's run-start Discover seeds
  // `discoverLockGold: 70` into the fresh skeleton, the resolved save omits the cleared key, and the merge put
  // the lock back — so the NEXT Discover a resumed Brackus took handed its pick over locked until 70 Gold spent.
  // Every sibling `openDiscover` sets from the spec is forced from the save here, not just the three above.
  state.discoverGolden = parsed.discoverGolden;
  state.discoverLockGold = parsed.discoverLockGold;
  state.discoverLockWave = parsed.discoverLockWave;
  state.discoverBorrowed = parsed.discoverBorrowed;
  state.discoverSetStats = parsed.discoverSetStats;
  state.discoverIntoShopUid = parsed.discoverIntoShopUid;
  state.discoverDuos = parsed.discoverDuos;
  // The HERO-POWER Discover leaks the same way (R-ANCSYS-02): `createRun('mimic')` seeds the turn-1 `powerOffer`, the
  // pick clears it, the save omits the key, and the merge put the offer back, so a resumed Mimic could pick a second
  // power the same turn. Force the saved values (absent = cleared), like the Discover family above.
  state.powerOffer = parsed.powerOffer;
  state.pendingPowerOffer = parsed.pendingPowerOffer;
  // A run-start CHOICE or BOOKING is an action too (R-PERSIST-02, player report 2027-01-01): The Storyteller's turn-1
  // adventure came back on every Continue, and a second pick swapped the Quest but kept its count; Guardian's turn-8
  // Epic Runeforge was booked again, so each Continue after it opened one more. `resumeRunStart.test.ts` covers every hero.
  state.questOffer = parsed.questOffer;
  state.epicForgeWave = parsed.epicForgeWave;
  // Heal saves from before the generalized Discover queue: fold the old single spell-Discover counter
  // (golden Black Belt Brian) into the new queue as that many spell specs.
  if (parsed.pendingSpellDiscovers && parsed.pendingSpellDiscovers > 0) {
    state.discoverQueue = [
      ...(state.discoverQueue ?? []),
      ...Array.from({ length: parsed.pendingSpellDiscovers }, () => ({ kind: 'spell' as const })),
    ];
  }
  delete state.pendingSpellDiscovers;
  // THE STARFORM's price (owner rule A, 2026-09-13) rides `ShopCard.cost`; a token saved before the price existed
  // (2026-09-12 saves) comes back at the fresh 6 — never at the flat minion cost the buy path would otherwise read.
  for (const o of state.shop ?? []) if (o.starform && o.cost === undefined) o.cost = 6;
  // Equipment charges moved from ONE shared allowance (`baseActivations` / `activationsSpent`) to a per-Equipment
  // own charge + a shared bonus pool (owner ruling 2026-09-11). A save from the old model carries the old keys
  // and no `bonusSpent` / `ownChargeSpent`; heal it to "nothing spent this turn" — the rebuild would have reset
  // it at the next Start of Turn anyway — and drop the legacy keys so nothing reads them by accident.
  if (parsed.equipment) {
    const saved = parsed.equipment as Partial<PlayerEquipmentState> & { baseActivations?: number; activationsSpent?: number };
    const healed: PlayerEquipmentState = {
      available: (saved.available ?? []).map((g) => ({ ...g, ownChargeSpent: g.ownChargeSpent ?? false })),
      bonusActivations: saved.bonusActivations ?? 0,
      bonusSpent: saved.bonusSpent ?? 0,
      temporaryCostReduction: saved.temporaryCostReduction ?? 0,
    };
    if (saved.selectedEquipmentId) healed.selectedEquipmentId = saved.selectedEquipmentId;
    if (saved.lastUsedEquipmentId) healed.lastUsedEquipmentId = saved.lastUsedEquipmentId;
    state.equipment = healed;
  }
  // Thymepiece: the retired "+30 seconds next turn" fields (2026-09-12 rework) and the retired card-discount
  // window `cardDiscountWindow` (2026-10-21 rework, now a sell bonus) are dropped from any save that still carries
  // them — an old open discount is NOT converted, it simply ends. An open sell window is healed against the saved
  // clock below.
  delete (state as { bonusTurnSeconds?: number }).bonusTurnSeconds;
  delete (state as { bonusTurnSecondsNextTurn?: number }).bonusTurnSecondsNextTurn;
  delete (state as { cardDiscountWindow?: unknown }).cardDiscountWindow;
  // THE DISPLAY-ONLY COMBAT PREVIEWS never survive a save (review 2026-09-22). The store saves DURING combat
  // ("the clock is irrelevant"), and on Continue the replay re-mounts at beat 0 and re-publishes its fold from
  // the top — so a persisted reading would be the fight's progress counted twice until settle cleared it. They
  // describe a replay that is no longer running; a resumed fight rebuilds them from the event log in one beat.
  state.fxEscalationPreview = undefined;
  state.fxSpellPowerPreview = undefined;
  state.fxSpellsCastPreview = undefined;
  state.fxFriendlyDeathPreview = undefined;
  state.fxBladeAttacksPreview = undefined;
  state.fxScoutPreview = undefined;
  state.fxConductorPreview = undefined;
  const win = state.sellBonusWindow;
  if (win && (typeof win.amount !== 'number' || win.amount <= 0)) state.sellBonusWindow = undefined;
  else if (win && win.untilClock !== null && typeof opts.turnRemaining === 'number' && opts.turnRemaining <= win.untilClock) {
    state.sellBonusWindow = undefined;
  }
  return state;
}

/** Walk a parsed save and rewrite every `cardId` that names a legacy id (see `LEGACY_CARD_IDS`) to its current id.
 *  One pass at load time, never per action; a no-op walk when the map is empty is skipped outright. */
function healLegacyCardIds(root: unknown): void {
  if (Object.keys(LEGACY_CARD_IDS).length === 0) return;
  const seen = new Set<object>();
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { for (const v of node) walk(v); return; }
    const rec = node as Record<string, unknown>;
    if (typeof rec.cardId === 'string' && LEGACY_CARD_IDS[rec.cardId]) rec.cardId = LEGACY_CARD_IDS[rec.cardId];
    for (const v of Object.values(rec)) walk(v);
  };
  walk(root);
}

/**
 * Card ids a saved run references that this build no longer has — non-empty means the save is unplayable
 * and Continue should be refused rather than crashing on the first `CARD_INDEX[id]` deref.
 *
 * `deserialize` deliberately does NOT throw: healing a save is best-effort and a partially-broken save is
 * still worth inspecting. The caller decides. This exists because a set whose cards get deleted (or a save
 * carried between branches mid-development) would otherwise surface as an undefined-property crash in the
 * HUD, with nothing pointing at the real cause.
 */
export function missingCardIds(state: RunState): string[] {
  const ids = new Set<string>();
  for (const c of [...state.board, ...state.hand, ...state.shop]) {
    if (!CARD_INDEX[c.cardId]) ids.add(c.cardId);
  }
  if (state.spell && !CARD_INDEX[state.spell.cardId]) ids.add(state.spell.cardId);
  return [...ids];
}
