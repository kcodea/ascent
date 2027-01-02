/**
 * Board snapshots + run replays (M3 — "difficulty learns from real player boards").
 *
 * A `BoardSnapshot` is the atom the game learns from: a normalized, serializable copy of the board a run
 * fought on a given wave. It's what gets stored in the board library and served back as a strength-matched
 * enemy — and since it's a plain `BoardMinion[]` + metadata, it drops straight into `simulate` for the
 * fight (the cardId carries the combat effects, so a served board behaves like the real one).
 *
 * A `Replay` is the *whole run* as `(seed, heroId, action-log)`. Because the engine is fully seeded, a
 * replay re-runs byte-identically — so every round's board is reconstructable headlessly from a few KB,
 * no need to store each board live. `replayRun` turns a replay into the per-wave snapshots.
 */
import { runTallyFor } from './runTally';
import { makeRng, type BoardMinion, type CombatOutcome, type CombatResult, type Keyword, type PendingCombatQuest, type QuestCombatMods, type Rng, type Tribe } from '@game/core';
import type { SetId } from '@game/content';
import type { RunCosmeticSnapshot } from '@game/progression';
import { CARD_INDEX } from '@game/content';
import { HEROES } from './heroes';
import { createRun, type Action, type RunState, type ShopCard, type RunMode, type RosslerFace } from './state';
import { ancientOfferOpen, ancientPairingHeroId, type AncientId } from './ancients';
import { releaseAncients } from './ancientsRelease';
import { reduce, playerCombatSideState } from './reducer';
import { pendingAimAnswer } from './aimAnswer';
import { handCardLocked, rubyStatBonus, spellAttackBonus, spellHealthBonus, tribesPlayedThisTurn } from './recruit';
import { unusedEquipmentCount } from './equipment';
import { gatherRunBuffs, type BuffRow } from './runBuffRows';
import type { ThreatId } from './threats';
import type { RecordedEmote } from './emotes';
import { countedGoldSpentThisTurn } from './goldSpent';
import { minionQuestCombatFields } from './minionQuest';

/** Where a pool board came from. 'self' = your own captured run; 'friend' = a friend's imported board;
 *  'house' = a board shipped with the game (seeded bot runs); 'synthetic' = computer-generated within a
 *  power band. Missing on a legacy snapshot → treat as 'house'. */
export type BoardOrigin = 'self' | 'friend' | 'house' | 'synthetic';

export interface BoardSnapshot {
  /** Schema version — bump on a breaking shape change so stored snapshots can be migrated or dropped. */
  v: 1;
  /** Stable client-stamped identity (a UUID), set by the UI capture layer when a finished run's boards are
   *  saved/uploaded — the key the fight-result ledger (`board_results`) attributes wins/losses to. Travels in
   *  the snapshot jsonb, so a board served as an opponent carries the id its owner stamped; the run's final board
   *  reuses its wave's id so the leaderboard slot and the served round-17 opponent share one identity. Absent on
   *  committed/synthetic boards + legacy captures (those are simply untracked). Never read by combat/matchmaking. */
  id?: string;
  wave: number;
  /** Combats WON before this board fought — the matchmaking key. You face a board with the same win count
   *  (the same point in its owner's climb), not the same wave. Optional for back-compat (missing → wave). */
  wins?: number;
  heroId: string;
  /** The run's Resolve (HP) at capture — shown on the opponent frame. */
  resolve: number;
  /** The run's Armor (extra effective HP) at capture — opponent-frame intel. Optional for back-compat:
   *  legacy captures + synthetic boards lack it → treated as 0 (no "+armor" shown). */
  armor?: number;
  /** Tavern tier at capture — opponent-frame intel. */
  tier: number;
  /** Triples (goldens) formed this run by capture — opponent-frame intel. */
  triples: number;
  /** The run's 5 active tribes — context for matchmaking / filtering. */
  tribes: Tribe[];
  threat: ThreatId;
  /** The fight's outcome at capture, if known (lets the library filter to e.g. boards that won). */
  result?: CombatOutcome;
  /** Σ(attack + health) over the board — the strength index used to match opponents by wave + power. */
  power: number;
  /** The board it fought: cardId + final (recruit-buffed) stats + keywords (+ golden / summonBonus).
   *  One-combat spell/power marks (bloodlust, partingCry, closedCasket, resummon) ARE carried since 2026-08-27:
   *  the snapshot is the board that actually fought. Since R-SYMMETRY-01 (2026-10-13) each minion also keeps its
   *  run-card uid as `sourceUid`: the owner's uid-keyed combat mods (Sable's Soulbind, Xerox's bond, Undying,
   *  Spellhide) name their bodies by it, and without it a served board's bond / Undying / re-cast matched nothing.
   *  Absent on older captures (those mods then simply find no body, as before). */
  minions: BoardMinion[];
  /** TRUE for boards captured since the 2026-08-27 snapshot-carries change: the one-combat marks (resummon /
   *  partingCry / closedCasket) travel on the minions themselves. `opponentBoard` uses this to skip its legacy
   *  Soren-Reclaim reconstruction heuristic — the exact player-marked instance is already recorded, and a
   *  markless new capture genuinely had no mark. Absent on legacy captures → the heuristic still runs. */
  marksCarried?: boolean;
  /** Run seed — provenance, and (with the action log) lets the exact run be replayed. */
  seed: number;
  /** Provenance of this board in the opponent pool (self / friend / house / synthetic). Optional for
   *  back-compat with legacy captures; missing → treated as 'house'. Stamped by the capture/build layer. */
  origin?: BoardOrigin;
  /** True for boards pulled from the live Supabase shared pool this session (stamped in `fetchAndRegisterPool`).
   *  `origin` can't distinguish these — another player's uploaded board and your own local capture are both
   *  `'self'` — so `pickOpponent` uses this flag to prefer the live shared pool. Absent for committed +
   *  local-captured boards. */
  remote?: boolean;
  /** The ACCOUNT that uploaded this board (`boards.user_id`), stamped by the client when the board arrives from
   *  the shared pool (pool whole-runs fix, 2026-09-29). Never part of an upload: a local capture has none. Read by
   *  lobby seat selection for the per-player seat cap, which counts your own runs like anyone's
   *  (R-LOBBY-08, owner 2026-09-30). Absent = unknown (committed pool, legacy caches): the display `author` stands in. */
  ownerId?: string;
  /** The RUN's strength percentile (1-100, `pool_runs.strength`), stamped by the client when the board arrives from
   *  the shared pool (board strength, R-LOBBY-09, 2026-09-30). Read by seat selection for the matchmaking band and by
   *  Match details. Never part of an upload (a local capture has none); absent = unscored. */
  runStrength?: number;
  /** The RUN's EARLY and LATE ratings (1-100, `pool_runs.strength_early` / `strength_late`: its rounds 1-9 and 10+
   *  board averages, each ranked among runs), stamped like `runStrength` (split bands, R-LOBBY-13, 2026-10-06). Read
   *  only by seat selection for the matchmaking band. Absent = unknown (a server or cache from before the early/late
   *  SQL; the band then reads `runStrength`) or unscored. */
  runStrengthEarly?: number;
  runStrengthLate?: number;
  /** The RUN's PEAK (1-100, `pool_runs.strength_peak`: its best real board percentile from round 4 on), stamped like
   *  `runStrength` (the peak cap, R-LOBBY-21, 2026-11-17). Read only by seat selection for the matchmaking band.
   *  Absent = not delivered (a server or cache from before the peak SQL) or unscored. */
  runStrengthPeak?: number;
  /** The RUN's MID GAME STRENGTH and FINAL BOARD STRENGTH (0-100, `pool_runs.strength_mid` / `strength_final`: fights
   *  won or tied out of 100 against 100 random boards of the same round; R-LOBBY-23, 2026-12-01), stamped like
   *  `runStrength`. Read only by seat selection for the matchmaking band. `runStrengthMid` is absent on a run that
   *  ended before round 9; both are absent on a run with no round scores or from a server or cache from before the
   *  round score SQL (the band's earlier limits then judge the run). */
  runStrengthMid?: number;
  runStrengthFinal?: number;
  /** UNRANKED (R-UNRANKED-04, 2026-12-02): the queue the board's game was played in, stamped at capture (`snapshotBoard`)
   *  and carried in the snapshot jsonb, so it reaches every client through the pool with no server change. Absent =
   *  Ranked (or a board from before queues). `trialId` names the Unranked trial (`UNRANKED_TRIALS`). Read only by seat
   *  selection's Unranked preference and by records; never by combat. */
  queue?: 'ranked' | 'unranked';
  trialId?: string;
  /** The skins its owner wore (skins v1, 2026-09-28): the run's recorded `cosmetics`, SCOPED to this board's
   *  hero and cards (handoff §13: only what the payload can show). Display only, never read by combat or
   *  matchmaking. Absent on every board from before skins = default art. */
  cosmetics?: RunCosmeticSnapshot;
  /** The EMOTES its owner used this round (owner 2026-10-13), each with its phase and its offset into that phase (ms
   *  since the shop turn / the combat started). Folded in by the UI capture layer (never by the pure `snapshotBoard`,
   *  which stays deterministic), and replayed at the same offsets beside the seat's rail portrait whenever this board
   *  is served (`emoteScheduleOf`). Display only. Absent on every board from before emotes, and on any board whose
   *  owner did not emote. Read through `parseRecordedEmotes` (the shared pool is untrusted). */
  emotes?: RecordedEmote[];
  /** Display name of the board's author — you or a friend. Shown on the opponent frame ("by Sam"). */
  author?: string;
  /** ISO date (YYYY-MM-DD) the board was captured or generated. Wall-clock, so it's stamped by the UI/tool
   *  layer (never inside the pure `snapshotBoard`, which must stay deterministic). */
  capturedAt?: string;
  /** The build this board was captured / baked under (`<pkg version>+<short git sha>`, e.g. `0.1.0+a1b2c3d`).
   *  Lets us identify + prune boards from old patches once the meta shifts. Stamped by the UI/tool layer (the
   *  pure `snapshotBoard` stays deterministic). Optional for back-compat (legacy boards lack it). */
  patch?: string;
  /** The card SET this board was built under. A board is only servable to a run playing the SAME set — its
   *  minions are that set's cards, so serving a set-2 board into a set-1 run would inject cards that run
   *  can't have. Stamped by the UI/tool layer alongside `patch`; legacy boards without it are treated as
   *  `set1` (every board that existed before sets did was built from set 1). */
  setId?: SetId;
  /** Wave-relative strength rating (0..1) — fraction of THIS WAVE's calibration ladder the board beats (see
   *  `rateBoardForWave`). Keyword/synergy-aware AND wave-relative (a strong wave-3 board ≠ a strong wave-15
   *  board), unlike `power`. Baked by `npm run pool`; the basis for pool curation / pruning weak boards.
   *  Optional (legacy/runtime boards may lack it). */
  rating?: number;
  /** The owner's run-LEVEL combat scalers at capture — so when this board is served as an opponent, its
   *  Grim / Taragosa / Watcher / Hoardbreaker / Pack Leader / Runescale scale with the value THIS run had, not
   *  the current player's (threaded per-side into `simulate` as `enemyScalers`). All optional / omitted when 0;
   *  legacy + procedural boards lack them → treated as 0 (the card's printed base, which is then accurate). */
  spellPower?: { attack: number; health: number }; // hero amplify + card spell bonus (Taragosa/Watcher/Hoardbreaker)
  deathrattles?: number; // Deathrattles triggered this game so far (Grim)
  spellsThisTurn?: number; // spells cast this recruit turn (Runescale Drake)
  shopSpellsThisTurn?: number; // SHOP spells cast this recruit turn (Cinderchef, R-SHOPSPELL-01)
  beastsPlayed?: number; // Beasts played this recruit turn (Pack Leader)
  spellsCast?: number; // lifetime spells cast this run (enemy Umbral Energy)
  beastBuyAtk?: number; // run-wide Beast Attack aura (enemy Beast aura)
  impAura?: { attack: number; health: number }; // run-wide Imp Aura (enemy Imp King / Brood Matron / Chef Raag summons)
  undeadAura?: { attack: number; health: number }; // Lantern of Souls / Watcher (combat-only, applies to ALL enemy Undead)
  undeadBuyAtk?: number; // Undead buy-time Attack slice (Deathswarmer / Forsaken Weaver / Karthus) — re-added to from-base Undead
  magneticAura?: { attack: number; health: number }; // Attachment/Magnetic aura (Scrap Herald / Banksly) — enemy from-base Magnetics
  fodderConsumed?: { attack: number; health: number }; // Fodder consumed this turn (enemy Abhorrent Horror's SC)
  /** The owner's assembled quest/rune COMBAT modifiers — so a served board reproduces its runes/quests at Start of
   *  Combat / on avenge / etc. Omitted when empty. Since R-SYMMETRY-01 (2026-10-13) this is EXACTLY the mods the
   *  owner's own fight used (`playerCombatSideState`): the hero's Ancient mods included (they used to be dropped,
   *  so a served Ancient board fought without its hero). Pre-emptive Assault (`attackFirstNext`) is still never
   *  captured (R-PREEMPTIVE-PLAYER-01). */
  questMods?: QuestCombatMods;
  /** The owner's picked ANCIENT (R-ANCIENTS-RELEASE-03): its id, the hero whose pairing is in play (the slot-0 power's
   *  hero, `ancientPairingHeroId`) and the wave it was picked on. DISPLAY ONLY: the Ancient's combat half already rides
   *  `questMods`; this lets the foe's hero-power tooltip, scouting and the rail name it and print its pairing text.
   *  Absent = no Ancient picked (or a capture from before 2026-11-16). */
  ancient?: { id: AncientId; heroId: string; wave?: number };
  /** ROSSLER's picked face (owner 2026-12-03): DISPLAY ONLY, so the foe's power button, a spectator and a replay show the
   *  face's art instead of his default power art (`rosslerPowerArtKey`). The face's combat half already rides `questMods`.
   *  Absent = not Rossler, or no face picked yet. */
  rosslerFace?: RosslerFace;
  /** The board's own score against the pool's reference (server-attached on pool boards): `raw` is the v2 score and
   *  `wave` the reference bucket it ranks in. DISPLAY ONLY: never read in combat or matchmaking. */
  poolScore?: { ref: string; raw: number; wave: number };
  /** On a run's final board: raw scores of that board against LATER reference rounds, keyed by round. DISPLAY ONLY:
   *  never read in combat or matchmaking. */
  poolCarried?: { ref: string; rounds: Record<string, number> };
  /** The owner's FIRST spell of the capture turn (Comet Conductor's Rally copies it). R-SYMMETRY-01. */
  firstSpellThisTurnId?: string;
  /** Rune of Spellhide's Start-of-Combat re-casts ({spellId, uid}: `uid` is the owner's run-card uid, which the
   *  board's minions carry as `sourceUid`). R-SYMMETRY-01. */
  spellhide?: { spellId: string; uid: string }[];
  /** The owner's active quests that can complete MID-COMBAT (their objective counts combat events), with their
   *  progress at capture — a served board completes them mid-fight exactly as its owner's fight did. R-SYMMETRY-01. */
  pendingQuests?: PendingCombatQuest[];
  /** Set 2 — the run's Ruby STRENGTH at capture (`rubyBonus`): the +X/+X its Rubies carry on top of 1/1.
   *  Without it a served Rune of Gemstorm / Geode Guardian / Candle Conduit plays bare 1/1 Rubies — the
   *  owner-reported hole (2026-08-06: "the gems were +16/+16 and the rune only buffed +2/+2"). */
  rubyBonus?: { attack: number; health: number };
  /** The Ruby strength the owner's OWN fight used (`rubyStatBonus`): `rubyBonus` plus, with Rune of the Spellstone, the
   *  run's spell power (R-SNAPSHOT-RUBY-01, 2026-10-17). `rubyBonus` stays the raw run value (the "Ruby power" readout
   *  shows it); THIS is what a served board's combat Rubies are minted at. Stored only with the Spellstone (without it
   *  the two are equal). Absent with the Spellstone = an older capture: the served side
   *  then recomputes it from `rubyBonus` + `spellPower` when the board's mods carry the Spellstone (`snapshotRubyPower`). */
  rubyPower?: { attack: number; health: number };
  /** CONDUCTOR's run-wide snowball N at capture — so a served board's mid-fight Shout re-fire pays the
   *  OWNER's accumulated +(2N)/+(3N), and its card text in combat reads that value too. */
  conductorBuff?: number;
  /** ORCHESTRAL (R-S6-ORCHESTRAL-01): improves counted by capture. */
  orchestralImproves?: number;
  /** Rune of the Wild Hunt's permanent escalation — where the owner's rune had grown to by capture. */
  wildHuntGrown?: number;
  /** Cards bought on the capture turn (Frenzied Excavator's Start-of-Combat Ruby scaler). */
  cardsBoughtThisTurn?: number;
  /** Run-wide per-card-type buffs (buffCardTypeRunWide) — sizes the owner's tokens summoned MID-FIGHT. */
  cardBuffs?: Record<string, { attack: number; health: number }>;
  /** Spell ids in the owner's hand at capture, in hand order (Vault Curator copies the left-most). */
  handSpellIds?: string[];
  /** Bucky: Dwarven Ales the owner cast last shop turn. */
  alesLastTurn?: number;
  /** The owner's accumulated Front-to-Back escalation, so a served Quil casts it at the strength its owner
   *  had built up — the same fidelity rule as `rubyBonus`. Absent = none. */
  spellEscalation?: { attack: number; health: number };
  /** The owner's LAST-cast Shop spell, so a served Sporebat casts what its owner had stored. */
  lastSpellCastId?: string;
  /** Runesnout Archivist's journal, so a served Archivist replays its own rather than the player's. */
  rememberedSpellIds?: string[];
  /** Rune of Living Growth: the run's Growth improvement, so a served board's Growth casts at its own value. */
  growthBonus?: number;
  /** Set 3 Whispers: the run's per-Whisper improvement (Runebind), so a served Whaloo casts its OWN run's Runebind. */
  whisperImprove?: Record<string, number>;
  /** Shouts re-fired on a served board mid-fight read their OWN run (R-REALTIME-03): Baby Gastrid's Gold spent,
   *  Recaller's last spell, Squirl Scout's snowball. Absent in older captures = 0 / none. */
  goldSpentThisTurn?: number;
  /** End of Turn effects fired on a served board mid-fight read their OWN run (R-ROOMWORKS-02). Absent = 0. */
  cardsPlayedThisTurn?: number;
  unusedEquipment?: number;
  lastSpellThisTurnId?: string;
  squirlScoutBuff?: number;
  /** Set 2 — lifetime Ruby casts (the Vaultkeeper "spell umbrella" text; display-only in combat). */
  rubyCasts?: number;
  /** Set 3 Spirits — Spirits played on the capture turn (a served Kindled Sprite's Rally READS it) and the run's
   *  shared Reveler value (display-only). Both were dropped before the 2026-09-10 parity pass. */
  spiritsPlayed?: number;
  revelerX?: number;
  /** Cards played on the capture turn, PER TRIBE (all-types cards count for every tribe) — the general channel
   *  behind `beastsPlayed` / `spiritsPlayed` (a served Bicycle Bob's Undead count, 2026-09-18). Both legacy
   *  scalars are still written so an older build reads the capture unchanged. */
  tribesPlayed?: Partial<Record<Tribe, number>>;
  /** The run-wide "played this game" tallies at capture (`RunState.tribeUnionPlays`): a served War Colt's Rally pays
   *  ITS run's count (Cascades Beasts, 2026-11-29). Absent = none (and every older capture). */
  tribeUnionPlays?: Record<string, number>;
  /** RUN-LEVEL TYPE OVERRIDES at capture (Rune of Drakko, 2026-10-03): the board bodies carry them as `addedTribes`;
   *  this map gives a served board's MID-FIGHT summons of that card the same types. */
  cardTribes?: Record<string, Tribe[]>;
  /** Minions in the owner's hand at capture, with live stats (Rope Wrangler / Water Dragon reach into it). */
  handMinions?: { uid: string; cardId: string; attack: number; health: number; keywords: Keyword[]; golden: boolean; locked?: true }[];
  /** Free hand slots at capture (hand cap minus every held card), so a served board's mid-fight minion grants are
   *  summonable exactly while they would have fit its owner's hand (R-HAND-GRANT-SUMMON-01). Absent in older
   *  captures: the fight falls back to 10 minus the listed hand minions + spells. */
  handRoom?: number;
  /** Set 2 — Elderhorn's chosen mode(s): extra fires for the owner's Beast triggers. */
  beastHuntExtra?: number;
  beastRitualExtra?: number;
  /** The owner's ACTIVE reward trophies at capture — completed quest ids + owned rune ids — so the opponent
   *  frame can show the same badges the player sees above their own frame. Only active rewards (a quest that's
   *  completed, a rune that's been bought). Omitted when empty; opponent-frame intel only, never read by combat. */
  quests?: string[]; // completed quest ids (QUEST_INDEX)
  runes?: string[]; // owned rune ids (RUNE_INDEX)
  /** THE SHOP BUFFS the owner had (owner 2026-11-08, R-MATCH-SHOPBUFF-01): the permanent run-wide buff on every minion
   *  bought from the Shop (`tavernBuyBonus`), with its per-source ledger (`tavernBuyBonusSources`), biggest first.
   *  Match History's "Shop buffs" button reads it. Always stamped (0/0 when there was none) so a game recorded with it can
   *  say "none", and its absence means a board captured before it existed. Display only, never read by combat. */
  shopBuff?: ShopBuffSnapshot;
  /** EVERY RUN-WIDE BUFF the owner had (owner 2026-11-16, R-MATCH-SHOPBUFF-01): the rows the in-game Buffs panel (the hero
   *  portrait's) showed at capture, from the same gatherer (`gatherRunBuffs`): Spell power, Ruby power, the Auras, Shop
   *  Stats and its sources, the Shop slot buffs, Max Gold and the rest. Match History's "Buffs" button reads it. Always
   *  stamped ([] when there was none); its absence means a board captured before it existed. Display only, never read by
   *  combat. */
  runBuffs?: BuffRow[];
}

/** The Shop buff a board's owner had at capture. `sources` sums to the total, except on a legacy save with no ledger. */
export interface ShopBuffSnapshot {
  attack: number;
  health: number;
  sources?: { source: string; attack: number; health: number }[];
}

/** The owner's permanent Shop buff (0/0 when there is none), R-MATCH-SHOPBUFF-01. */
export function shopBuffSnapshotOf(s: Pick<RunState, 'tavernBuyBonus' | 'tavernBuyBonusSources'>): ShopBuffSnapshot {
  const atk = s.tavernBuyBonus?.atk ?? 0, hp = s.tavernBuyBonus?.hp ?? 0;
  const sources = Object.entries(s.tavernBuyBonusSources ?? {})
    .filter(([, v]) => v && (v.atk || v.hp))
    .map(([source, v]) => ({ source, attack: v.atk, health: v.hp }))
    .sort((a, b) => (b.attack + b.health) - (a.attack + a.health) || a.source.localeCompare(b.source));
  return { attack: atk, health: hp, ...(sources.length ? { sources } : {}) };
}

/**
 * Controls the smart bot's card-picking behaviour in `autoplayRun`. All fields optional so callers
 * can mix-and-match: tribe commitment alone already produces far better boards than the pure greedy
 * bot; layering in `cardWeight` (from real-board frequency analysis) and `fidelity` lets you dial the
 * output anywhere from "weak early board" to "peak tribe synergy".
 */
export interface BotOptions {
  /** Commit to this tribe: tribe-matching cards score +3, neutrals +1, off-tribe +0. */
  preferTribe?: Tribe;
  /**
   * Per-card frequency weight derived from real board analysis — higher = more preferred.
   * Called with `(cardId, wave)` so the bot can prefer different cards as the run progresses.
   */
  cardWeight?: (cardId: string, wave: number) => number;
  /**
   * 0..1 — how often the bot takes the highest-scored shop card instead of a random one.
   * 1.0 = always optimal (peak power); 0.0 = always random (current greedy baseline).
   * Values in between spread output across the power spectrum without any extra logic.
   */
  fidelity?: number;
}

function scoreCard(cardId: string, wave: number, opts: BotOptions): number {
  const def = CARD_INDEX[cardId];
  if (!def) return 0;
  let score = 0;
  if (opts.preferTribe) {
    score += def.tribe === opts.preferTribe || def.tribe2 === opts.preferTribe ? 3
      : def.tribe === 'neutral' ? 1
      : 0;
  }
  if (opts.cardWeight) score += opts.cardWeight(cardId, wave);
  return score;
}

function pickBuyTarget(shop: ShopCard[], wave: number, opts: BotOptions, rng: Rng): string {
  const fidelity = opts.fidelity ?? 1;
  if (fidelity <= 0) return shop[0]!.uid; // no preference — greedy first-card
  const scored = [...shop]
    .map((c) => ({ uid: c.uid, score: scoreCard(c.cardId, wave, opts) }))
    .sort((a, b) => b.score - a.score);
  // With probability `fidelity` take the best-scored card; otherwise pick uniformly at random.
  if (rng.int(100) < Math.round(fidelity * 100)) return scored[0]!.uid;
  return scored[rng.int(scored.length)]!.uid;
}

const sumPower = (b: BoardMinion[]): number => b.reduce((s, m) => s + m.attack + m.health, 0);

/** A clean, transferable copy of the run's board (drops run-specific instance refs). */
function cleanBoard(s: RunState): BoardMinion[] {
  return s.board.map((c) => ({
    cardId: c.cardId,
    sourceUid: c.uid, // R-SYMMETRY-01: the owner's uid-keyed combat mods (Soulbind, Xerox bond, Undying, Spellhide) name bodies by it
    attack: c.attack,
    health: c.health,
    keywords: [...c.keywords],
    ...(c.golden ? { golden: true } : {}),
    ...(c.addedTribes && c.addedTribes.length ? { addedTribes: [...c.addedTribes] } : {}), // Anomaly Reactor: a spell-added tribe (combat folds it into tribe2; the display badge reads it)
    ...(c.bloodlust ? { bloodlust: true } : {}), // Bloodlust: a pending Start-of-Combat immune out-of-turn strike
    ...(c.chosenOption !== undefined ? { chosenOption: c.chosenOption } : {}), // Choose One: which branch this body became, so a served/restored board reads the same single branch
    ...(c.taughtSpellId ? { taughtSpellId: c.taughtSpellId } : {}), // Mage-Pup: the spell it learned, so a restored/served Pup still names it
    ...(c.summonBonus ? { summonBonus: c.summonBonus } : {}),
    ...(c.chefGranted ? { chefGrantedLast: c.chefGranted } : {}), // Rune of the Chef: a served Chef pays its OWNER's tally
    ...(c.eotBonus ? { eotBonus: c.eotBonus } : {}), // Ritualist: carry the accrued per-tick grant so a served board reads + plays true
    ...(c.sellBonus ? { sellBonus: c.sellBonus } : {}), // Trail Forager: carry the sell bonus so a served board reads its live sell value
    ...(c.eotTick ? { eotTick: c.eotTick } : {}), // Frontdrake / Money Maker / Vineweaver: carry the cadence counter for live text
    ...(c.rallyMechAtk ? { rallyMechAtk: c.rallyMechAtk } : {}),
    ...(c.rallySpellWeld ? { rallySpellWeld: c.rallySpellWeld } : {}),
    // Per-minion accruals, so a board served as an opponent is as strong AND reads as accurately as the board
    // it was captured from (combat seeds each from the BoardMinion — see minion.ts; `opponentBoard` restores
    // them symmetrically): Sergeant's improved Deathrattle HP-grant, Tara's ascend progress, Guel's on-board
    // spell tally, Flowing Monk's triple-combine bonus. Without these a served minion showed its printed base
    // rule text and fought weaker than the real board did.
    ...(c.hpGrantBonus ? { hpGrantBonus: c.hpGrantBonus } : {}),
    ...(c.ascendProgress ? { ascendProgress: c.ascendProgress } : {}),
    ...minionQuestCombatFields(c), // QUEST (minion keyword): a served copy keeps counting from its real progress (or stays paid)
    ...(c.core ? { core: c.core } : {}), // NEXUS: the Core's Pulse, Shards and Awakenings, so a served Core works and reads right
    ...(c.spellProgress ? { spellProgress: c.spellProgress } : {}), // Archmagus Guel: on-board spell tally
    ...(c.spiritTally ? { spiritTally: c.spiritTally } : {}), // Set 3 Spirits: Forest Colossus's Spirits-since-played (SoC reads it)
    // Vaultkeeper: its improve is a RUN-WIDE tally (`tribeUnionPlays`), not a per-copy one, so a served copy carries
    // its OWNER's count in the tally slot its live text + step counter read (display-only: nothing is played in combat).
    ...((): { spiritTally?: number } => { const t = runTallyFor(c.cardId, s.tribeUnionPlays); return t ? { spiritTally: t } : {}; })(),
    ...(c.damageDealt ? { damageDealt: c.damageDealt } : {}), // Pummel (Han Gover, Goldvein): the lifetime damage meter, so a served copy pays out from its real total (carry-over ruling 2026-09-21)
    ...(c.soldProgress ? { soldProgress: c.soldProgress } : {}), // Runic Archivist: display-only, so a served copy prints its count
    ...(c.boardFirstSpellId ? { boardFirstSpellId: c.boardFirstSpellId } : {}), // Spell Warden: display-only
    ...(c.overflowBonus ? { overflowBonus: c.overflowBonus } : {}), // Flowing Monk: flat triple-combine grant bonus
    // Per-instance COMBAT state (mirrors the reducer's own player board→combat mapping): without these a served
    // board fought differently than the real one did — Gravetwin's copied Echo never procced, Bloodbinder's Rally
    // used the wrong stat, the Bloodlust weld-Rally + the "All tribes" flag went missing.
    ...(c.copiedEcho?.length ? { copiedEcho: c.copiedEcho.map((e) => ({ ...e, ...(e.params ? { params: { ...e.params } } : {}) })) } : {}), // Gravetwin: its copied Deathrattle procs on combat death
    ...(c.grantedEffects?.length ? { grantedEffects: c.grantedEffects.map((e) => ({ ...e, ...(e.params ? { params: { ...e.params } } : {}) })) } : {}), // runtime shop grafts (Echo Mimic / Grave Body / Contract Rewrite / Rune of Rebirth) — a served board's grafted Deathrattle fires (owner ruling 2026-08-27)
    ...(c.whisperTick ? { whisperTick: c.whisperTick } : {}), // Hatcher: its Whisper's tier, for the served card's live text
    ...((c.seedEchoes ?? 0) + (c.seedEchoesTemp ?? 0) > 0 ? { seedEchoes: (c.seedEchoes ?? 0) + (c.seedEchoesTemp ?? 0) } : {}), // Seed (Set 3): a served body's Drake Pup Echo stacks fire too
    ...(c.echoStripped ? { echoStripped: true as const } : {}), // "without Echo" mark — a served shop-stripped copy stays silent in combat too (owner ruling 2026-08-27)
    ...(c.impBank ? { impBank: { ...c.impBank } } : {}), // Ashen Heir: the bank rides the snapshot (cloned), so a served Heir pays out mid-fight (owner ruling 2026-08-27)
    // ONE-COMBAT SPELL/POWER MARKS (owner ruling 2026-08-27, q-snap-one-combat-marks): carried exactly like
    // `bloodlust` (the same shape) — the snapshot is the board that actually FOUGHT, marks included.
    ...(c.resummon ? { resummon: true as const } : {}), // Soren's Reclaim: the exact instance the player marked
    ...(c.partingCry ? { partingCry: true as const } : {}), // Parting Cry: its Shout fires when the served copy dies
    ...(c.closedCasket ? { closedCasket: true as const } : {}), // Closed Casket: the served copy detonates at Start of Combat
    ...(c.bloodbinderMode ? { bloodbinderMode: c.bloodbinderMode } : {}), // Bloodbinder: which stat this fight's Rally gives Fodder (atk/hp)
    ...(c.bloodlustRally ? { bloodlustRally: true as const } : {}), // Bloodlust weld: on-attack Rally (give a friendly minion this minion's Attack)
    ...(c.allTribes ? { universalTribe: true as const } : {}), // Anomaly Reactor "All": counts as every tribe in combat
    // Per-source recruit-buff breakdown ("Spirit Fire ×2: +6/+6") — carried so a captured board can show
    // HOW its minions were buffed in the right-click inspect (leaderboard / served opponent). Cloned so the
    // snapshot never shares the run board's arrays.
    ...(c.buffs && c.buffs.length ? { buffs: c.buffs.map((b) => ({ ...b })) } : {}),
  }));
}

/**
 * Snapshot the board a run fought this wave. Call right after a combat is set up (`faceOmen`), when the
 * board is final and `lastCombat.result` is known. Pure — the caller stamps any wall-clock time.
 */
/**
 * The player board at Start of Combat AFTER SoC effects fire (buffs / keywords / shields / SoC summons) but BEFORE
 * the first attack — reconstructed from a CombatResult's `initial.player` + its SoC-phase events (every event up to
 * the first `attack`). Pure; order matches the combat-start board, with SoC-summoned minions appended.
 *
 * A test / fidelity helper only (2026-09-21). It USED to feed the Hall of Champions / Career final board (the
 * 2026-08 "board WITH its Start-of-Combat buffs" ask); the recorded final board is now the POST-SETTLE run board
 * (`endStateBoard` in the UI store, owner ask 2026-09-21), so nothing player-facing reads this any more.
 */
export function socBoard(result: CombatResult): BoardMinion[] {
  const units = result.initial.player.map((m) => ({
    uid: m.uid, cardId: m.cardId, attack: m.attack, health: m.health, keywords: [...m.keywords] as Keyword[], golden: m.golden, buffs: m.buffs,
  }));
  const byUid = new Map(units.map((u) => [u.uid, u]));
  for (const e of result.events) {
    if (e.type === 'attack') break; // SoC phase ends at the first swing
    if (e.type === 'buff') { const u = byUid.get(e.target); if (u) { u.attack += e.attack; u.health += e.health; } }
    else if (e.type === 'sc' && e.setHealth !== undefined) { const u = byUid.get(e.source); if (u) u.health = e.setHealth; } // an enemy's Weaken
    else if (e.type === 'keyword') { const u = byUid.get(e.target); if (u && !u.keywords.includes(e.keyword)) u.keywords.push(e.keyword); }
    else if (e.type === 'shieldUp') { const u = byUid.get(e.target); if (u && !u.keywords.includes('DS')) u.keywords.push('DS'); }
    else if (e.type === 'summon' && e.side === 'player') {
      const m = e.minion;
      const nu = { uid: m.uid, cardId: m.cardId, attack: m.attack, health: m.health, keywords: [...m.keywords] as Keyword[], golden: m.golden, buffs: m.buffs };
      units.push(nu); byUid.set(m.uid, nu);
    }
  }
  return units.map(({ uid: _uid, ...m }) => m as BoardMinion);
}

/**
 * The run's recorded skins narrowed to one board: its hero's skin and the skins of cards actually on it, plus the
 * account-wide hero attack, title, portrait frame and card plate. Pure
 * key scoping (no catalog lookup, so capture stays deterministic and a retired item is still RECORDED: the
 * renderer decides whether it shows, and a restore brings it back on old boards too). Undefined when nothing
 * applies, so a skinless board serializes exactly as before.
 */
export function scopeCosmetics(c: RunCosmeticSnapshot | undefined, heroIds: readonly string[], cardIds: readonly string[]): RunCosmeticSnapshot | undefined {
  if (!c) return undefined;
  const pick = (m: Readonly<Record<string, string>> | undefined, keys: readonly string[]): Record<string, string> | undefined => {
    if (!m) return undefined;
    const out: Record<string, string> = {};
    for (const k of keys) if (typeof m[k] === 'string') out[k] = m[k]!;
    return Object.keys(out).length ? out : undefined;
  };
  const hero = pick(c.heroSkinByHeroId, heroIds);
  const minion = pick(c.minionSkinByCardId, cardIds);
  // The hero attack is account-wide (2026-09-28): every board keeps it, so the player it strikes sees it.
  const attack = typeof c.heroAttack === 'string' ? c.heroAttack : undefined;
  // So is the equipped title (2026-09-28): every board keeps it, so the players it meets see it.
  const title = typeof c.title === 'string' ? c.title : undefined;
  // And the portrait frame (2026-10-01): every board keeps it, so the players it meets see the ring.
  const frame = typeof c.portraitFrame === 'string' ? c.portraitFrame : undefined;
  // And the card plate (2026-10-14): every board keeps it, so the players it meets see it on its cards.
  const plate = typeof c.cardPlate === 'string' ? c.cardPlate : undefined;
  if (!hero && !minion && !attack && !title && !frame && !plate) return undefined;
  return {
    ...(hero ? { heroSkinByHeroId: hero } : {}), ...(minion ? { minionSkinByCardId: minion } : {}),
    ...(attack ? { heroAttack: attack } : {}), ...(title ? { title } : {}), ...(frame ? { portraitFrame: frame } : {}),
    ...(plate ? { cardPlate: plate } : {}),
  };
}

/** The run's picked Ancient as a snapshot / record carries it (R-ANCIENTS-RELEASE-03), or undefined when none is picked. */
export function ancientSnapshotOf(s: RunState): BoardSnapshot['ancient'] {
  const a = s.ancientsEnabled ? s.ancients : undefined;
  if (!a?.picked) return undefined;
  return { id: a.picked, heroId: ancientPairingHeroId(s), ...(a.awakenedWave ? { wave: a.awakenedWave } : {}) };
}

export function snapshotBoard(s: RunState): BoardSnapshot {
  const minions = cleanBoard(s);
  const cosmetics = scopeCosmetics(s.cosmetics, [s.heroId], minions.map((m) => m.cardId));
  // Run-LEVEL combat scalers at capture, so a served opponent's Grim / Taragosa / Pack Leader / Runescale
  // scales with the value THIS run had (threaded per-side into simulate as `enemyScalers`). Beasts-played
  // mirrors the reducer's own combat derivation (playedThisTurn, filtered to Beasts). Each field is omitted
  // when 0 so plain boards stay lean and legacy captures (no field → 0) read the card's accurate printed base.
  const spellPowerAtk = spellAttackBonus(s);
  const spellPowerHp = spellHealthBonus(s);
  // Through the shared predicate, NOT a raw tribe compare — this line and the reducer's own combat derivation
  // are a declared derivation pair (docbot/derivations.test.ts): when they disagree, a served board's Pack
  // Leader fights weaker than its owner's did. The raw compare here missed all-types minions after the reducer
  // was fixed (#1216) — exactly the drift the pair-test now pins.
  const tribesPlayed = tribesPlayedThisTurn(s); // ONE per-tribe map (2026-09-18); the two legacy scalars are read off it
  const beastsPlayed = tribesPlayed.beast ?? 0;
  // Active reward trophies — the same set the player sees in their own badges (completed quests + owned runes).
  const quests = (s.activeQuests ?? []).filter((q) => q.completed).map((q) => q.questId);
  const runes = [...(s.ownedRunes ?? [])];
  const shopBuff = shopBuffSnapshotOf(s);
  // The owner's HAND, split the same way the reducer splits it for the player side: spell ids in hand order
  // (Vault Curator) and minions with live stats (Rope Wrangler / Water Dragon).
  const handSpellIds = s.hand.filter((c) => CARD_INDEX[c.cardId]?.spell).map((c) => c.cardId);
  const spiritsPlayed = tribesPlayed.spirit ?? 0;
  const handMinions = s.hand
    .filter((c) => { const d = CARD_INDEX[c.cardId]; return !!d && !d.spell && !d.ruby; })
    .map((c) => ({ uid: c.uid, cardId: c.cardId, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: c.golden, ...(handCardLocked(s, c) ? { locked: true as const } : {}) }));
  // The assembled quest/rune/hero combat modifiers, EXACTLY as the owner's own fight assembles them (R-SYMMETRY-01:
  // one builder, so a served board reproduces its runes, quests AND its hero's Ancient mods in combat).
  // Pre-emptive Assault is a PLAYER-ONLY carry (owner 2026-10-07: "pre-emptive assault is a player only carry. dont
  // let enemies cast this"; R-PREEMPTIVE-PLAYER-01): it is never captured, so no served board can hold it.
  const own = playerCombatSideState(s);
  const { attackFirstNext: _playerOnly, ...qmods } = own.questMods;
  void _playerOnly;
  const pendingQuests = own.pendingQuests ?? [];
  const spellhide = own.spellhide ?? [];
  const pickedAncient = ancientSnapshotOf(s);
  const rubyPower = rubyStatBonus(s); // what `playerCombatSideState` hands the owner's own fight (Spellstone folds spell power in)
  return {
    v: 1,
    wave: s.wave,
    wins: s.history.reduce((n, r) => (r === 'win' ? n + 1 : n), 0),
    heroId: s.heroId,
    resolve: s.resolve,
    ...(s.armor ? { armor: s.armor } : {}),
    tier: s.tier,
    triples: s.triplesMade,
    tribes: [...s.tribes],
    threat: s.threat,
    result: s.lastCombat?.result,
    power: sumPower(minions),
    minions,
    marksCarried: true, // one-combat marks travel on the minions (2026-08-27) — gates the legacy Soren heuristic off
    ...(cosmetics ? { cosmetics } : {}),
    // UNRANKED (R-UNRANKED-04): a board recorded in an Unranked game says so, and names its trial, so an Unranked table can
    // seat Unranked runs first (R-UNRANKED-02) and the weekly Aether Cup can tell the queues apart. Absent = Ranked.
    ...(s.mode === 'lobby' && s.queue === 'unranked' ? { queue: 'unranked' as const, ...(s.trialId ? { trialId: s.trialId } : {}) } : {}),

    seed: s.seed,
    ...(spellPowerAtk || spellPowerHp ? { spellPower: { attack: spellPowerAtk, health: spellPowerHp } } : {}),
    ...(s.deathrattlesTriggered ? { deathrattles: s.deathrattlesTriggered } : {}),
    ...(s.spellsThisTurn ? { spellsThisTurn: s.spellsThisTurn } : {}),
    ...(s.shopSpellsThisTurn ? { shopSpellsThisTurn: s.shopSpellsThisTurn } : {}),
    ...(beastsPlayed ? { beastsPlayed } : {}),
    ...(s.spellsCast ? { spellsCast: s.spellsCast } : {}),
    ...(s.conductorBuff ? { conductorBuff: s.conductorBuff } : {}),
    ...(s.orchestralImproves ? { orchestralImproves: s.orchestralImproves } : {}),
    ...(s.beastBuyAtk ? { beastBuyAtk: s.beastBuyAtk } : {}),
    ...(s.impBuff?.attack || s.impBuff?.health ? { impAura: { attack: s.impBuff.attack, health: s.impBuff.health } } : {}),
    ...(s.undeadAttackBonus || s.undeadHealthBonus ? { undeadAura: { attack: s.undeadAttackBonus ?? 0, health: s.undeadHealthBonus ?? 0 } } : {}),
    ...(s.undeadBuyAtk ? { undeadBuyAtk: s.undeadBuyAtk } : {}),
    ...(s.magneticBuyAtk || s.magneticBuyHp ? { magneticAura: { attack: s.magneticBuyAtk ?? 0, health: s.magneticBuyHp ?? 0 } } : {}),
    ...(s.fodderConsumedThisTurn?.attack || s.fodderConsumedThisTurn?.health ? { fodderConsumed: { attack: s.fodderConsumedThisTurn.attack, health: s.fodderConsumedThisTurn.health } } : {}),
    questMods: qmods, // always present, `{}` for a side with no mods (what every saved board has held)
    ...(pickedAncient ? { ancient: pickedAncient } : {}),
    ...(s.rosslerFace ? { rosslerFace: s.rosslerFace } : {}),
    ...(s.firstSpellThisTurnId ? { firstSpellThisTurnId: s.firstSpellThisTurnId } : {}),
    ...(spellhide.length ? { spellhide: spellhide.map((h) => ({ ...h })) } : {}),
    ...(pendingQuests.length ? { pendingQuests: pendingQuests.map((p) => ({ ...p })) } : {}),
    ...(quests.length ? { quests } : {}),
    ...(runes.length ? { runes } : {}),
    shopBuff,
    runBuffs: gatherRunBuffs(s),
    ...(s.rubyBonus?.attack || s.rubyBonus?.health ? { rubyBonus: { attack: s.rubyBonus.attack, health: s.rubyBonus.health } } : {}),
    ...(s.runeSpellstone ? { rubyPower } : {}), // R-SNAPSHOT-RUBY-01: with the Spellstone the owner's fight reads the folded value (without it, rubyBonus already is)
    ...(s.runeWildHuntGrown ? { wildHuntGrown: s.runeWildHuntGrown } : {}),
    ...(s.cardsBoughtThisTurn ? { cardsBoughtThisTurn: s.cardsBoughtThisTurn } : {}),
    ...(Object.keys(s.cardBuffs ?? {}).length ? { cardBuffs: { ...s.cardBuffs } } : {}),
    ...(handSpellIds.length ? { handSpellIds } : {}),
    ...(s.alesCastThisTurn ? { alesLastTurn: s.alesCastThisTurn } : {}),
    ...(s.frontToBackBonus || s.frontToBackBonusH
      ? { spellEscalation: { attack: s.frontToBackBonus, health: s.frontToBackBonusH } } : {}),
    ...(s.lastSpellCastId ? { lastSpellCastId: s.lastSpellCastId } : {}),
    ...(s.rememberedSpellIds?.length ? { rememberedSpellIds: [...s.rememberedSpellIds] } : {}),
    ...(s.growthBonus ? { growthBonus: s.growthBonus } : {}),
    ...(s.whisperImprove && Object.keys(s.whisperImprove).length ? { whisperImprove: { ...s.whisperImprove } } : {}),
    ...(countedGoldSpentThisTurn(s) ? { goldSpentThisTurn: countedGoldSpentThisTurn(s) } : {}), // COUNTED Gold (Big Spender): Baby Gastrid / Rope Wrangler mid-fight
    ...(s.playedThisTurn?.length ? { cardsPlayedThisTurn: s.playedThisTurn.length } : {}),
    ...(unusedEquipmentCount(s) ? { unusedEquipment: unusedEquipmentCount(s) } : {}),
    ...(s.lastSpellThisTurnId ? { lastSpellThisTurnId: s.lastSpellThisTurnId } : {}),
    ...(s.squirlScoutBuff ? { squirlScoutBuff: s.squirlScoutBuff } : {}),
    ...(s.rubyCasts ? { rubyCasts: s.rubyCasts } : {}),
    ...(spiritsPlayed ? { spiritsPlayed } : {}),
    ...(Object.keys(tribesPlayed).length ? { tribesPlayed } : {}),
    ...(s.tribeUnionPlays && Object.keys(s.tribeUnionPlays).length ? { tribeUnionPlays: { ...s.tribeUnionPlays } } : {}),
    ...(s.cardTribes && Object.keys(s.cardTribes).length ? { cardTribes: Object.fromEntries(Object.entries(s.cardTribes).map(([k, v]) => [k, [...v]])) } : {}),
    ...(s.revelerX ? { revelerX: s.revelerX } : {}),
    ...(handMinions.length ? { handMinions } : {}),
    ...(own.handRoom !== undefined ? { handRoom: own.handRoom } : {}),
    ...(s.beastHuntExtra ? { beastHuntExtra: s.beastHuntExtra } : {}),
    ...(s.beastRitualExtra ? { beastRitualExtra: s.beastRitualExtra } : {}),
  };
}

/**
 * The most-represented tribe on a snapshot's board, with its count — the "5 undead" intel for the
 * opponent frame. Dual-types count for both their tribes; ties resolve to the first seen on the board.
 * Null for an empty board. Looks tribes up via CARD_INDEX (snapshot minions carry only cardId).
 */
export function dominantTribe(snap: BoardSnapshot): { tribe: Tribe; count: number } | null {
  const counts = new Map<Tribe, number>();
  for (const m of snap.minions) {
    const def = CARD_INDEX[m.cardId];
    if (!def) continue;
    for (const t of [def.tribe, def.tribe2]) {
      if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  let best: { tribe: Tribe; count: number } | null = null;
  for (const [tribe, count] of counts) {
    if (!best || count > best.count) best = { tribe, count };
  }
  return best;
}

export interface Replay {
  seed: number;
  heroId: string;
  actions: Action[];
  /** The run's MODE. Absent = `'ascent'` (every replay recorded before lobby runs existed).
   *  Load-bearing: a lobby run replayed as an Ascent run diverges from its first combat, so its captured boards
   *  were wrong — the bug behind "lobby runs don't save snapshots" (owner 2026-07-29). */
  mode?: RunMode;
}

/**
 * Re-run a recorded action log from its seed and collect a board snapshot at each wave's combat. This is
 * how `(seed, action-log)` from real play becomes the per-wave board library, headlessly + deterministically.
 */
export function replayRun(replay: Replay, initial?: RunState): { final: RunState; snapshots: BoardSnapshot[] } {
  // `initial` lets the caller supply a fully-built starting state — needed for lobby runs, whose seats are
  // attached by `createLobbyRun` and not by `createRun(…, 'lobby')` alone. Passed in rather than imported so
  // this module doesn't take a dependency on `lobby/`, which already depends on this one.
  let s = initial ?? createRun(replay.seed, replay.heroId, replay.mode);
  const snapshots: BoardSnapshot[] = [];
  for (const action of replay.actions) {
    const before = s;
    s = reduce(s, action);
    // A snapshot is the board that *fought* — captured the moment a combat is set up (board final,
    // result computed). Rejected actions return the same ref, so guard on a real transition.
    if (action.type === 'faceOmen' && s !== before && s.lastCombat) snapshots.push(snapshotBoard(s));
  }
  return { final: s, snapshots };
}

/**
 * The bootstrap opponent pool. A greedy bot plays a fixed set of seeded runs and we capture the per-wave
 * board it fought on — real, buildable boards (the stand-in until captured player / friend boards grow the
 * pool in step 3). Deterministic (fixed seeds + the seeded engine), so it's a *static* pool the way
 * `OPPONENT_POOL` requires (replay-faithful). The app injects it at startup; the headless harnesses + tests
 * leave the pool empty (procedural baseline) and only call this explicitly. Generate it while `OPPONENT_POOL`
 * is still empty so the bot itself faces the procedural baseline — don't bootstrap off an already-served pool.
 */
const BOOTSTRAP_SEEDS = [1, 2, 3, 7, 11, 42, 101, 777, 1000, 2024, 31337, 90210];
const BOOTSTRAP_HEROES = HEROES.map((h) => h.id); // vary the hero per seed → varied boards + opponent portraits

/**
 * Greedily auto-play one seeded run as a given hero, capturing the board snapshot at each combat. Deterministic.
 *
 * `maxBoards` stops the run once that many boards are captured. The boards it returns are an exact PREFIX of the
 * full recording (same seed, same deterministic loop), which is what makes it a cheap probe: lobby seat
 * selection asks `autoplayRun(seed, hero, undefined, 1)` "will this seat's recording field anything at all?"
 * for a fraction of a full recording's cost.
 */
export function autoplayRun(seed: number, heroId?: string, opts?: BotOptions, maxBoards = Infinity, setId?: SetId, ancients?: boolean): BoardSnapshot[] {
  const steps = autoplaySteps(seed, heroId, opts, maxBoards, setId, ancients);
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}

/** `autoplayRun`, pausing after every action (with the boards captured so far, a list that keeps growing), so a caller can spread one recording over many short slices
 *  (R-PERF-SEAT-SLICES-01). The boards are the same however it is cut: all the state is the run it holds. */
export function* autoplaySteps(seed: number, heroId?: string, opts?: BotOptions, maxBoards = Infinity, setId?: SetId, ancients?: boolean): Generator<readonly BoardSnapshot[], BoardSnapshot[], void> {
  // `setId` (Practice's DEV set picker, 2026-10-26): record on that card set. Absent = `createRun`'s default.
  // ANCIENTS (R-ANCIENTS-RELEASE-02): a generated seat plays the same game as the player, so its run reads the release
  // switch at creation like every player run (`releaseAncients`). `ancients` overrides it (tests, tools).
  let s = releaseAncients(createRun(seed, heroId, undefined, undefined, setId), ancients);
  // Separate RNG for bot pick decisions — doesn't touch the game's own seeded stream.
  const botRng: Rng | null = opts?.preferTribe || opts?.cardWeight ? makeRng(seed ^ 0xb07b07) : null;
  const snaps: BoardSnapshot[] = [];
  let steps = 0;
  // Hand cards whose aim found no legal answer this turn (see the pending-aim branch): not replayed until the next wave.
  const aimSkip = new Set<string>();
  let aimSkipWave = -1;
  // Every branch below goes through `step`, which reports whether the action actually moved the state. That
  // report is load-bearing: a blocked action used to `continue` regardless, and a hand card that could never be
  // played (a targeted set-2 spell with no legal target, a Ruby on an empty board) spun the loop until the
  // 5000-step guard and returned an EMPTY recording — which silently turned every lobby seat into a live bot
  // (the 2026-07-31 lobby perf regression). Blocked now means "try the next branch", never "spin".
  const step = (action: Parameters<typeof reduce>[1]): boolean => {
    const next = reduce(s, action);
    if (next === s) return false;
    s = next;
    return true;
  };
  while (s.phase !== 'gameover' && s.phase !== 'victory' && snaps.length < maxBoards && steps++ < 5000) {
    yield snaps;
    if (s.questOffer) { if (step({ type: 'buyQuest', index: 0 })) continue; break; } // quest shop → buy to open the turn
    // The Runeforge (universal on turns 6/9 since Set 2 went live) blocks every non-forge action while open —
    // before this branch existed, recordings silently ended at wave 5. It BUYS the first offered rune it can
    // afford (fix 2026-09-29, R-LOBBY-07): the recording plays a generated LOBBY SEAT, and every real run in the
    // live pool owns a rune from wave 6 on (141 of 146 runs forge on turn 6), so a generated seat that always
    // skipped read to the player as "an opponent with no rune" on round 6 (owner report 2026-09-29). Only when
    // nothing is affordable does it skip.
    if (s.runeforgeOffer) {
      let bought = false;
      const offers = s.runeforgeOffer.length; // `step` replaces `s`, and a buy closes the forge
      for (let i = 0; i < offers && !bought; i++) bought = step({ type: 'buyRune', index: i });
      if (bought) continue;
      if (step({ type: 'skipRuneforge' })) continue;
      break;
    }
    // The hero-power Discover (Mimic at the start of EVERY turn, Void on turn 4, the Power Shifter spell) is
    // mandatory and blocks every other action, faceOmen included. Before this branch existed a Mimic recording
    // bailed on turn 1 with ZERO boards, so a generated Mimic lobby seat never fielded a board (bug 2026-09-28).
    if (s.powerOffer) { if (step({ type: 'pickPower', index: 0 })) continue; break; }
    if (s.discover) {
      let idx = 0;
      if (opts?.preferTribe) {
        // Pick the first discover option that matches the committed tribe; default to 0.
        for (let i = 0; i < s.discover.length; i++) {
          const def = CARD_INDEX[s.discover[i]!];
          if (def?.tribe === opts.preferTribe || def?.tribe2 === opts.preferTribe) { idx = i; break; }
        }
      }
      if (step({ type: 'discover', index: idx })) continue;
      break;
    }
    if (s.chooseOne) { if (step({ type: 'chooseOne', index: 0 })) continue; break; }
    // A PENDING AIM (an aimed Shout, a targeted Choose One, Common Ground's second pick). The aim has its own legality
    // rule (Baby Gastrid takes a friendly DWARF, a spell may take a Shop minion), so the left-most body is not always a
    // legal answer, and a refused pick used to end the recording right there (`autoplayRun(11, 'soren')` stopped at
    // wave 6 on a Baby Gastrid). `pendingAimAnswer` is the first body the reducer accepts (the left-most board body is
    // still tried first, so every recording that already worked is unchanged). Nothing accepted: it backs out (the card
    // stays in hand, unplayed for the rest of this turn so the loop cannot reopen the same aim), and a committed aim an
    // older save holds is left for End Turn, which resolves it on a random legal target (R-TARGET-07).
    if (s.pendingTarget) {
      const aimUid = s.pendingTarget.uid;
      const answer = pendingAimAnswer(s)!;
      if (answer.type === 'cancelChoice') {
        if (aimSkipWave !== s.wave) { aimSkipWave = s.wave; aimSkip.clear(); }
        aimSkip.add(aimUid);
      }
      if (step(answer)) continue;
      if (step({ type: 'faceOmen' })) { if (s.lastCombat) snaps.push(snapshotBoard(s)); continue; }
      break;
    }
    // THE ANCIENTS AWAKENING (R-ANCIENTS-RELEASE-02): the offer refuses End Turn, so a recording that never answered it
    // ended at the awakening and the seat went boardless. Answered after the other modals (the reducer takes the pick
    // only once they are closed). The offer is a seeded draw of three, so its first option is a seeded pick.
    if (ancientOfferOpen(s)) { if (step({ type: 'pickAncient', id: s.ancients!.offer![0]! })) continue; break; }
    if (s.phase === 'combat') { if (step({ type: 'resolveCombat' })) continue; break; }
    if (s.hand.length > 0 && s.board.length < 7) {
      // First PLAYABLE card, not blindly hand[0] — an unplayable card in slot 0 must not wedge the whole hand.
      let played = false;
      for (const c of s.hand) { if (aimSkipWave === s.wave && aimSkip.has(c.uid)) continue; if (step({ type: 'play', uid: c.uid })) { played = true; break; } }
      if (played) continue; // otherwise fall through: nothing in hand can be played right now
    }
    if (s.embers >= 3 && s.board.length + s.hand.length < 7 && s.shop.length > 0) {
      const uid = opts && botRng ? pickBuyTarget(s.shop, s.wave, opts, botRng) : s.shop[0]!.uid;
      if (step({ type: 'buy', uid })) continue; // blocked buy (can't afford this one) → fall through
    }
    if (s.tier < 6 && s.embers >= s.upgradeCost && step({ type: 'upgrade' })) continue;
    if (!step({ type: 'faceOmen' })) break; // no progress anywhere — bail rather than spin
    if (s.lastCombat) snaps.push(snapshotBoard(s));
  }
  return snaps;
}

/**
 * Build the bootstrap opponent pool: every per-wave board from the greedy bot's seeded runs. Deterministic
 * — same seeds → an identical pool. Call this once at startup, while `OPPONENT_POOL` is still empty.
 *
 * `optsFor` is optional: when provided, it returns per-run `BotOptions` (tribe commitment, frequency
 * weights, fidelity) so `build-pool.ts` can produce boards across the full power spectrum instead of
 * pure greedy output. Omitting it (or returning `{}`) preserves the original greedy behaviour.
 */
export function buildBootstrapPool(
  seeds: number[] = BOOTSTRAP_SEEDS,
  optsFor?: (seed: number, idx: number) => BotOptions,
): BoardSnapshot[] {
  return seeds.flatMap((seed, i) =>
    autoplayRun(seed, BOOTSTRAP_HEROES[i % BOOTSTRAP_HEROES.length], optsFor?.(seed, i)),
  );
}
