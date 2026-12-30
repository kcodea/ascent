import type { BoardMinion, CombatOutcome, CombatResult, Tribe } from '@game/core';
import { SETS, liveSets, poolFor, snapshotFallbackOf, type GauntletBuffs, type SetId } from '@game/content';
import type { BoardSnapshot } from '../snapshot';
import { emoteScheduleOf, type EmotePhase, type RecordedEmote } from '../emotes';
import type { RunCosmeticSnapshot } from '@game/progression';
import { makeRng, simulate } from '@game/core';
import { seatCombatSide } from '../boardSide';
import { setIdOf } from '../cardPool';
import { CARD_INDEX } from '@game/content';
import { HEROES, playableHeroes } from '../heroes';
import { roundLossCap, seatsAliveOf } from '../reducer';
import { createRun, liveSetFor, type RunState, type PracticeConfig } from '../state';
import { releaseAncients } from '../ancientsRelease';
import { normalizePracticeTribes, practiceSetOf } from '../practiceTribes';
import { runeLiveStateOfSnapshot, type RuneLiveState } from '../runeLiveState';
import { createPracticeBotLobby } from './practiceBots';
import { botSeat, hybridSeat, type SeatPolicy } from './seats';
import { MAX_SEATS_PER_PLAYER, MAX_SEATS_PER_PLAYER_SHORT, MIN_RUN_WAVES, borrowableRuns, heldPlayerRuns, playerRunByKey, playerRunsFrom, runOwnerOf, seatablePlayerRuns, snapshotSeat, type PlayerRun } from './snapshotSeats';
import { OPPONENT_POOL } from '../opponents';
import { handleKeyOf, uniqueHandleFor, adjectiveHandle } from './handles';
import type { LobbyEncounter, LobbyRules, PreparedBoard, SeatDriver } from './types';
import { lobbyRulesOf, seatStartingArmor } from './lobby';
import { tiedKnockoutPlacement } from './placement';
import { authoredSeat, type AuthoredOmen } from './tutorialSeats';
import { seatableByQueue, trialById, trialSeatBonusArmor, type LobbyQueue } from './unranked';
import { STRENGTH_BANDS, STRENGTH_TIER_LIMITS, bandSteps, practiceStrengthBand, bandDistanceOf, runInStrengthBand, strengthSeatTierOf, type StrengthBand } from './strengthBands';

/**
 * THE PLAYER'S LOBBY — the serializable half.
 *
 * `LobbyState` (lobby.ts) holds live `SeatDriver` objects, which are closures. `RunState` is deep-cloned on
 * every dispatch and persisted, so it cannot hold those. This is the shape that CAN live on a run: plain data
 * describing each seat, with drivers rebuilt on demand from `(kind, seed, heroId)`.
 *
 * That works because every driver is a pure function of its seed and hero — the same inputs always replay the
 * same boards — so a reloaded run reconstructs byte-identical opponents rather than storing them. It costs a
 * recompute on load and buys determinism, save/replay support, and a `RunState` that stays cloneable.
 */
/** One seat's public state at a round's lock (VERSUS): what a lobby seat's recorded snapshot would show. */
export interface VersusSeatScout {
  tier?: number;
  triples?: number;
  quests?: string[];
  runes?: string[];
}

export interface LobbySeatState {
  id: string;
  label: string;
  heroId: string;
  kind: 'player' | 'hybrid' | 'bot' | 'snapshot' | 'authored';
  /** `snapshot` seats only: which real player run drives this seat. Stored rather than the boards themselves so
   *  the lobby stays small and serializable; resolved against the registered pool by `driverFor`. */
  runKey?: string;
  /** `authored` seats only (the tutorial): the course's per-round omen board table (index = round − 1). Plain
   *  data so the seat stays serializable; `driverFor` builds an `authoredSeat` driver from it. Every authored
   *  seat in a tutorial lobby carries the SAME table, so the player faces the round's board whatever the pairing. */
  authoredBoards?: AuthoredOmen[][];
  /** Authored seats only — climb one tavern tier every N rounds (capped at 6), which is what makes losing to
   *  this seat actually cost Resolve (face damage = opponent tier + surviving minions). Absent = pinned tier 1,
   *  which is what the tutorial wants. See `authoredTierFor`. */
  authoredTierRamp?: number;
  /** Authored seats only — the tier the climb starts from (default 1). The top practice-bot levels open higher. */
  authoredTierStart?: number;
  /** Authored seats only (Gauntlet): the opponent's tavern tier for each round (index = round − 1). Wins over
   *  `authoredTierRamp` for every round it covers. */
  authoredTiers?: number[];
  /** Authored seats only (Gauntlet): the opponent's runes, each active from `fromRound` on (they stack). */
  authoredRunes?: { fromRound: number; runeId: string }[];
  /** Authored seats only (Gauntlet): the run-wide buffs IN FORCE each round (index = round − 1), already folded
   *  forward (`effectiveBuffs`) and trimmed to the non-zero ones. Each is the `BoardSnapshot` scaler of the same
   *  name, so `authoredSeat` spreads it onto the round's snapshot and combat reads it as a real run's. */
  authoredBuffs?: Partial<GauntletBuffs>[];
  /** Authored seats only (VERSUS): what the opponent's own run showed at each round's lock (index = round − 1): its
   *  triples, completed quest ids and owned rune ids, read by the rail's scout card (`boardIntel` via the snapshot).
   *  The tier rides `authoredTiers`. Display only. */
  authoredScouts?: (VersusSeatScout | null)[];
  /** Gauntlet's opponent: the settle never charges this seat, so it can never be eliminated (the player's goal
   *  is to SURVIVE, not to knock it out). Its hits are still recorded as 0 dealt to it. */
  invulnerable?: true;
  /** Practice-bot seats only — the difficulty damage multiplier applied to this table's seat-vs-seat fights
   *  (and mirrored on the player's fight by `practiceBotDamageMult`). Absent everywhere else = 1. */
  botDamageMult?: number;
  /** Practice-bot pacing: how hard bot seats hit EACH OTHER. See `BOT_SEAT_DAMAGE_MULT`. Absent = fall back
   *  to `botDamageMult`, which is what an in-progress practice run saved before 2026-08-30 carries. */
  botSeatDamageMult?: number;
  /** The seed its driver is rebuilt from. Unused for the player seat, whose board is the live run. */
  seed: number;
  resolve: number;
  armor: number;
  /** The Armor this seat STARTED on, when the lobby knows it better than the hero table (VERSUS, 2026-10-26: a Summit
   *  room's +10, a Duos team's shared pool). Read only through `seatStartingArmor` (the rail's full bar). */
  startArmor?: number;
  alive: boolean;
  /** Which policy drives this seat. Absent = the default in `botSeat`; 'legacy' selects the old greedy bot. */
  policy?: SeatPolicy;
  /** GENERATED seats of a set-scoped bot table only (`LobbySeatOptions.setScopedBots`, Practice's DEV set picker,
   *  2026-10-26): the card set this seat's run plays, so its recording and probe draw from that set's pool, not the
   *  live one. Absent everywhere else: the seat plays `createRun`'s default set, exactly as before. */
  setId?: SetId;
  placement?: number;
  eliminatedRound?: number;
  /** Scouting intel about the board this seat last fielded against another SEAT (a fight against the player never
   *  writes it), as of that round. The production bots' scouting reads it; the rail's hover card does NOT any more
   *  (it reads `seatScoutIntel`, the current round, R-LOBBY-SCOUT-01).
   *
   *  RECORDED at settle, never derived on demand. `prepare()` costs 200-900 ms for a bot seat, so calling it
   *  from a render to answer "what tier is seat 5 on" would stall the shop phase once per hovered seat. Settle
   *  already prepares every board, so this is free there. */
  intel?: SeatIntel;
  /** `snapshot` seats only (skins v1, 2026-09-28): the skins that seat's OWNER wore in the recorded run, copied at
   *  lobby creation so the seat is its own record: a saved lobby, a replay and the end screen all show exactly
   *  these, whatever the pool or the owner's loadout does later. Display only. Absent = default art. */
  cosmetics?: RunCosmeticSnapshot;
}

/** What one seat's last-fielded board looked like, for the rail's hover card. */
export interface SeatIntel {
  /** Tavern tier the board was captured at. */
  tier: number;
  /** Triples made this run. */
  triples: number;
  /** The board's DOMINANT tribe — the one most of its bodies share, which is what reads as "what they're
   *  playing". Absent when the board is all-neutral or empty. */
  topTribe?: Tribe;
  /** How many of the board's bodies share `topTribe` — the count behind the dominant-tribe read. Absent
   *  exactly when `topTribe` is (all-neutral or empty board). */
  topTribeCount?: number;
  /** Round the intel is from, so a stale read is visible rather than presented as current. */
  round: number;
  /** COMPLETED quest ids on that board's run — the same set the seat's owner sees in their own badges.
   *  Surfaced on the rail hover (owner ask 2026-08-03) so scouting tells you what an opponent is actually
   *  running, not just its shape. Omitted when empty. */
  quests?: string[];
  /** OWNED rune ids on that board's run. Same contract as `quests`. */
  runes?: string[];
  /** The grown value of its self-improving runes at capture (Wild Hunt, Packcraft, Beastial Swarm), so the scout
   *  card's rune text prints the CURRENT number, never the base (R-RUNE-LIVE-TEXT-01). Omitted when none. */
  runeLive?: RuneLiveState;
  /** The first spell that board's run cast in its captured turn (`BoardSnapshot.firstSpellThisTurnId`), so the scout
   *  card's Rune of Recollection tip can name the spell it copies, as the owner's own badge does
   *  (R-RAIL-SCOUT-RUNE-TIP-02). Display only; omitted when the seat holds no rune or the snapshot never recorded it. */
  firstSpellId?: string;
  /** The seat's picked ANCIENT on that board (`BoardSnapshot.ancient`), so the scout card names it under the hero power
   *  (R-ANCIENTS-RELEASE-03). Display only; omitted when none is picked. */
  ancient?: BoardSnapshot['ancient'];
  /** ROSSLER's picked face on that board (`BoardSnapshot.rosslerFace`): the scout card wears that face's power art. */
  rosslerFace?: BoardSnapshot['rosslerFace'];
}

export interface RunLobby {
  version: 1;
  seed: number;
  /** The card SET this lobby's run is pinned to. Stored so a RESTORED lobby re-resolves its snapshot seats
   *  against the same set — the seat only keeps a `runKey`, and that key (`author|hero|seed`) says nothing
   *  about which set the run was played under. Absent on lobbies saved before this field existed; those are
   *  set 1, like every other pre-sets record. */
  setId?: SetId;
  round: number;
  /** `seats[0]` is always the live player. */
  seats: LobbySeatState[];
  encounters: LobbyEncounter[];
  finished: boolean;
  rules: LobbyRules;
  /** TUTORIAL ONLY — how many OPPONENT seats should still be standing after round N (1-based index N-1).
   *  A tutorial lobby's opponents are authored stat-lines, and every one of them fields the SAME board each
   *  round, so their mutual fights draw and nobody is ever knocked out: the table stayed 8-wide to the end and
   *  the last round felt like any other. This schedule is an authored INPUT to an already-authored lobby —
   *  it retires seats through the REAL elimination path (damage → `alive` → placement → the rail's own
   *  elimination treatment), so the arc reads as a table thinning out into a final duel. The player's seat is
   *  never touched by it, and their own combat is still simulated for real (owner ask 2026-08-21). */
  tutorialSeatsRemaining?: number[];
  /** What the shared opponent pool held for this lobby's set AT CREATION (fix 2026-09-28). Read-only
   *  bookkeeping for telemetry — it never feeds seat selection, pairing or any RNG, so it cannot move a
   *  replay. Absent on lobbies built before the field existed and on authored / bot-only lobbies. */
  poolAtStart?: LobbyPoolStats;
  /** OFFLINE = UNRATED (owner 2026-09-28: "offline = unrated"). Stamped at creation when no opponent seat is a
   *  recorded player run (every seat generated). Such a lobby moves no rank, division, promotion or demotion.
   *  Read through `lobbyIsUnrated`, which also derives it from the seats for a lobby saved before the stamp. */
  /** `'unranked'` (owner 2026-12-02, R-UNRANKED-01): the game was started from the Unranked tab, so it moves no rank
   *  or MMR whoever sits at it. Stamped by `createLobbyRun` for an Unranked trial. */
  unrated?: 'all-generated' | 'unranked';
  /** VERSUS GROUP (owner 2026-10-24, R-VERSUS-GROUP-01): the player's opponent for `round`, fixed by the server's
   *  round-robin schedule (`versusGroupPairings`). `playerOpponent` serves this seat instead of pairing the table, so
   *  the rail's next-opponent mark and the combat scene name exactly who (or which Copy) the player fights. Display
   *  lobbies only; absent everywhere else. */
  forcedOpponent?: { round: number; seatId: string };
  /** DUOS (R-DUOS-ORDER-01): the rail ids of the seats that fight first this round. The rail puts each on top of its team. */
  duosFirstIds?: string[];
  /** OPPONENTS FIRST (owner 2026-10-31, R-RANKED-OPPONENTS-FIRST-01): this table was picked BEFORE the player's hero
   *  (`createLobbyTable`, at the ranked Play), and the player's hero offer was then rolled from the heroes no seat
   *  holds. The run flag that versions the order: absent = the table of before (picked after the hero, skipping it).
   *  Bookkeeping only: the seats are stored, so a saved / replayed lobby never re-picks either way. */
  opponentsFirst?: true;
}

/** Player-run boards available to a lobby when it was built (non-synthetic, this set only). */
export interface LobbyPoolStats {
  /** Total servable player boards for the set. */
  boards: number;
  /** Distinct recorded runs long enough to hold a seat (what `playerRunsFrom` returns). */
  runs: number;
  /** `boardsByWave[w - 1]` = boards recorded at wave `w`. */
  boardsByWave: number[];
  /** Where the client's live pool came from when the lobby was built (`network`, `cache`, `mixed`, `none`).
   *  Stamped by the UI after creation; the sim never reads it. Absent headless. */
  source?: string;
  /** MATCHMAKING BAND (R-LOBBY-09, 2026-09-30): the strength band asked for (the player's rank), the band the
   *  seats were finally drawn from, and how many widening steps that took. Absent = no band (Platinum, no rank,
   *  Practice, headless). Bookkeeping for telemetry only, like the rest of this record. */
  band?: { requested: StrengthBand; used: StrengthBand | null; widenings: number };
  /** Widening steps the POOL FETCH took to find enough runs for the band (stamped by the UI, like `source`). */
  fetchWidenings?: number;
}

/** Count the player boards a lobby on `setId` could draw from. Pure over the pool; no RNG. */
export function lobbyPoolStatsOf(pool: readonly BoardSnapshot[] = OPPONENT_POOL, setId?: SetId, knownRuns?: number): LobbyPoolStats {
  const boardsByWave: number[] = [];
  let boards = 0;
  for (const s of pool) {
    if ((s.origin ?? 'house') === 'synthetic' || !s.minions?.length) continue;
    if (setId && (s.setId ?? 'set1') !== setId) continue;
    boards++;
    const w = Math.max(1, Math.floor(s.wave));
    while (boardsByWave.length < w) boardsByWave.push(0);
    boardsByWave[w - 1]!++;
  }
  return { boards, runs: knownRuns ?? playerRunsFrom(pool, undefined, setId).length, boardsByWave };
}

/**
 * LOBBY POOL TELEMETRY (fix 2026-09-28). A rated lobby once sat seven generated seats because the opponent
 * pool had not loaded; this row makes that visible in `run_telemetry`. `allGenerated` is the alarm: every
 * opponent seat was a hybrid or bot, none a recorded player run.
 */
export interface LobbyPoolTelemetry {
  poolBoards: number | null;
  poolRuns: number | null;
  poolBoardsByWave: number[] | null;
  poolSource: string | null;
  /** The matchmaking band asked for and used (`"0-30"`, `"uncapped"`), the widening steps seat selection took,
   *  and those the pool fetch took. All null without a band (R-LOBBY-09). */
  strengthBand: string | null;
  strengthBandUsed: string | null;
  bandWidenings: number | null;
  poolFetchWidenings: number | null;
  /** The lobby was unrated: every opponent seat was generated, or it is an Unranked game (see `lobbyIsUnrated`). */
  unrated: boolean;
  /** UNRANKED (R-UNRANKED-04): the queue the game was played in. Absent on rows from before 2026-12-02 (= ranked). */
  queue?: LobbyQueue;
  seats: { recorded: number; hybrid: number; bot: number; authored: number };
  allGenerated: boolean;
  /** Recorded seats this client could NOT resolve to their run, so a generated stand-in fielded their boards
   *  (`lobbyStandIns`, R-LOBBY-SERVE-01). Should always be 0; absent on rows from before 2026-10-17. */
  standIns?: number;
}

/** Every opponent seat is generated (hybrid / bot), none a recorded player run. Authored (tutorial) tables
 *  are not "generated" in this sense; they are never rated anyway. */
export function lobbyAllGenerated(lobby: Pick<RunLobby, 'seats'>): boolean {
  let generated = 0;
  for (const s of lobby.seats) {
    if (s.kind === 'snapshot' || s.kind === 'authored') return false;
    if (s.kind === 'hybrid' || s.kind === 'bot') generated++;
  }
  return generated > 0;
}

/** OFFLINE = UNRATED (owner 2026-09-28). True for a lobby stamped unrated at creation, and for any lobby whose
 *  seats are all generated (covers saves from before the stamp and any other path to an all-bot table). The
 *  server applies the same rule to the seat keys it is sent (`submit-rating`). */
export function lobbyIsUnrated(lobby: Pick<RunLobby, 'seats' | 'unrated'>): boolean {
  return lobby.unrated === 'all-generated' || lobby.unrated === 'unranked' || lobbyAllGenerated(lobby);
}

/** UNRANKED (R-UNRANKED-01): the lobby was started from the Unranked tab (unrated by choice, not for want of players). */
export function lobbyIsUnranked(lobby: Pick<RunLobby, 'unrated'> | null | undefined): boolean {
  return lobby?.unrated === 'unranked';
}

/** QUITTING COSTS RATING (owner 2026-09-29, R-RANK-05). The placement an UNFINISHED lobby run takes when
 *  the player abandons it: the lowest place still open at that moment, which is the number of seats still
 *  alive (8th with nobody out, 7th with one seat out, and so on). Null when there is nothing to abandon: no
 *  lobby, a finished run (`gameover` / `victory` settle through the normal run end), or a player seat already
 *  out (it holds its own placement). Mode-agnostic: whether the placement is RATED is the caller's gate. */
export function abandonPlacementOf(run: Pick<RunState, 'phase' | 'lobby'>): number | null {
  const lobby = run.lobby;
  if (!lobby || run.phase === 'gameover' || run.phase === 'victory') return null;
  const me = lobby.seats.find((seat) => seat.id === 's0');
  if (!me || !me.alive) return null;
  const alive = lobby.seats.filter((seat) => seat.alive).length;
  return alive >= 1 ? alive : null;
}

const bandLabel = (b: StrengthBand | null): string => (b ? `${b.min}-${b.max}` : 'uncapped');

export function lobbyPoolTelemetryOf(lobby: RunLobby): LobbyPoolTelemetry {
  const seats = { recorded: 0, hybrid: 0, bot: 0, authored: 0 };
  for (const s of lobby.seats) {
    if (s.kind === 'snapshot') seats.recorded++;
    else if (s.kind === 'hybrid') seats.hybrid++;
    else if (s.kind === 'bot') seats.bot++;
    else if (s.kind === 'authored') seats.authored++;
  }
  return {
    unrated: lobbyIsUnrated(lobby),
    queue: lobbyIsUnranked(lobby) ? 'unranked' : 'ranked',
    poolBoards: lobby.poolAtStart?.boards ?? null,
    poolRuns: lobby.poolAtStart?.runs ?? null,
    poolBoardsByWave: lobby.poolAtStart?.boardsByWave ?? null,
    poolSource: lobby.poolAtStart?.source ?? null,
    strengthBand: lobby.poolAtStart?.band ? bandLabel(lobby.poolAtStart.band.requested) : null,
    strengthBandUsed: lobby.poolAtStart?.band ? bandLabel(lobby.poolAtStart.band.used) : null,
    bandWidenings: lobby.poolAtStart?.band?.widenings ?? null,
    poolFetchWidenings: lobby.poolAtStart?.fetchWidenings ?? null,
    seats,
    allGenerated: lobbyAllGenerated(lobby),
    standIns: lobbyStandIns(lobby).length,
  };
}

/**
 * Drivers are expensive to build (a recorded seat autoplays a whole run), so they are cached per
 * `(kind, seed, heroId)`. Never persisted — rebuilt on load, which is deterministic because every driver is a
 * pure function of its seed and hero.
 *
 * But a LIVE driver is stateful: it advances its own run as rounds are asked for. Two lobbies started from the
 * same seed derive the same seat seeds, so without a reset the second would inherit drivers already advanced to
 * the first lobby's final round and replay something different — measured as a determinism failure across two
 * same-seed lobbies in one process. `createRunLobby` therefore evicts its seats' drivers, so a fresh lobby
 * always starts from fresh opponents.
 */
const DRIVERS = new Map<string, SeatDriver>();

/**
 * A seat driver's cache key. An AUTHORED seat's driver reads its board table when it is built, and a Versus opponent's
 * table grows one board per committed round, so its key carries the table's length and the seat's label: a lobby that
 * grew a round, or the other side's view of the same match (the same seed and, with two players on one hero, the same
 * hero), is never served a driver built from another table (R-SPECTATE-SAMEHERO-01). Every other seat is unchanged.
 */
const driverKey = (seat: LobbySeatState): string =>
  `${seat.kind}:${seat.seed}:${seat.heroId}:${seat.runKey ?? ''}${seat.kind === 'authored' ? `:${seat.label}:${seat.authoredBoards?.length ?? 0}` : ''}${seat.setId ? `:${seat.setId}` : ''}`;

/** Evict cached drivers for these seats, so a newly created lobby starts them from round 1. */
export function resetLobbyDrivers(seats: readonly LobbySeatState[]): void {
  for (const seat of seats) DRIVERS.delete(driverKey(seat));
}

/**
 * Build ONE seat's driver and its board for the CURRENT round, ahead of the round that needs it.
 *
 * A hybrid seat's recording is an autoplayed run (~100ms), and it is built lazily so lobby creation stays off
 * the hero-select transition. Lazily, though, means "all seven at once during the first combat" — the hitch
 * moves rather than goes. The UI calls this per seat in idle time during the shop phase, so by the time the
 * round resolves the work is already done. It also covers a RESUMED lobby, whose driver cache is empty: those
 * seats have to be rebuilt AND re-advanced to wherever the lobby had got to.
 *
 * Safe to call any number of times, in any order: a driver is cached, and asking for a round it has already
 * reached is a no-op. Doing it early can't change what the lobby produces — this is exactly the request the
 * round itself would make.
 */
export function warmLobbySeat(lobby: RunLobby, index: number): void {
  const seat = lobby.seats[index];
  if (!seat || seat.kind === 'player' || !seat.alive) return;
  const d = driverFor(seat, lobby.setId);
  if (!d) return;
  if (!d.prepare(lobby.round)) d.finalBoard?.();
}

/**
 * `warmLobbySeat` in slices (R-PERF-SEAT-SLICES-01): work while `more()` says yes, return true once the seat is ready.
 * Only a generated recording is cut up (it is the one 50 to 100 ms build); every other driver is cheap and is warmed
 * whole. A round that needs a half-built seat finishes it on the spot, with the same boards.
 */
export function warmLobbySeatStep(lobby: RunLobby, index: number, more: () => boolean): boolean {
  const seat = lobby.seats[index];
  if (seat && seat.kind !== 'player' && seat.alive && driverFor(seat, lobby.setId)?.build?.(more) === false) return false;
  warmLobbySeat(lobby, index);
  return true;
}

/**
 * A LIVE-GAME WATCHER'S RECORDINGS (owner 2026-10-16: "spectators should get as close to 1:1 experience as a player",
 * R-SPECTATE-SEATS-01). A watcher's own opponent pool was sampled for the WATCHER's rank, so it rarely holds the
 * recorded runs seated in the game being watched, and those seats fell back to generated stand-ins: a different next
 * opponent board, scout cards from the last settle. The watcher fetches exactly those runs (by run key) and hands them
 * here; `driverFor` serves a snapshot seat from them first, so the watcher's rail, scout cards and opponent preview
 * read the very boards the player's client reads.
 *
 * Kept APART from the opponent pool on purpose: these runs were drawn for someone else's band, and registering them
 * would make them candidates for the watcher's own next table (R-PRACTICE-RANK-01). Only `driverFor` reads this, and
 * only for a seat that names the run. Returns the keys now held. `null` clears (leaving the game).
 */
const WATCHED_RUNS = new Map<string, PlayerRun>();
export function setWatchedSeatRuns(boards: readonly BoardSnapshot[] | null): string[] {
  WATCHED_RUNS.clear();
  // The same grouping and completeness checks the pool applies (`playerRunsFrom`): a cut-down recording never drives.
  for (const run of boards ? playerRunsFrom(boards, MIN_RUN_WAVES) : []) WATCHED_RUNS.set(run.key, run);
  return [...WATCHED_RUNS.keys()];
}
/** Is this run held for a watched game (`setWatchedSeatRuns`)? */
export const hasWatchedSeatRun = (key: string): boolean => WATCHED_RUNS.has(key);

/**
 * RECORDED SEATS THAT WOULD BE SERVED BY A STAND-IN (R-LOBBY-SERVE-01, owner 2026-10-17: "we need the game serving
 * integrity to be literally perfect"). A `snapshot` seat stores only its run key; when neither a watched game's
 * recordings nor this session's pool holds that run, `driverFor` seats a generated stand-in under the player's name.
 * That must never be silent: the store saves every lobby's seat recordings with the game so a resume can always
 * resolve them, waits for the pool on an older save, and reports any seat still listed here (telemetry `standIns`).
 */
export function lobbyStandIns(lobby: Pick<RunLobby, 'seats' | 'setId'>): LobbySeatState[] {
  const want = lobby.seats.filter((s) => s.kind === 'snapshot' && !!s.runKey && !WATCHED_RUNS.has(s.runKey));
  if (!want.length) return [];
  const held = new Set(heldPlayerRuns(undefined, undefined, lobby.setId).map((r) => r.key));
  return want.filter((s) => !held.has(s.runKey!));
}

export function driverFor(seat: LobbySeatState, setId?: SetId): SeatDriver | null {
  if (seat.kind === 'player') return null; // the live run supplies the player's board
  const key = driverKey(seat);
  let d = DRIVERS.get(key);
  if (!d) {
    if (seat.kind === 'authored') {
      // Tutorial: an authored omen board table, not a recorded run or a bot. Fields the course's board for
      // the current round and never progresses (see `authoredSeat`).
      d = authoredSeat(seat);
    } else if (seat.kind === 'snapshot') {
      // A restored lobby can land in a session whose pool doesn't hold that run (different device, pruned
      // patch, backend offline). Falling back to a bot keeps the table full instead of silently dropping a
      // seat and changing the shape of someone's saved game.
      const run = seat.runKey ? (WATCHED_RUNS.get(seat.runKey) ?? playerRunByKey(seat.runKey, undefined, setId)) : null;
      d = run ? snapshotSeat(run, seat.policy) : hybridSeat(seat.seed, seat.heroId, seat.label, seat.policy, seat.setId);
    } else {
      d = seat.kind === 'bot'
        ? botSeat(seat.seed, seat.heroId, seat.label, seat.policy, seat.setId)
        : hybridSeat(seat.seed, seat.heroId, seat.label, seat.policy, seat.setId);
    }
    DRIVERS.set(key, d);
  }
  return d;
}

/** Build the 7 opponent seats for a player's lobby. Deterministic from the lobby seed. */
/** Fisher–Yates on a copy, driven by the caller's RNG — the seat-fill draw (see `createRunLobby`). */
function shuffleRuns<T>(runs: readonly T[], rng: { int: (n: number) => number }): T[] {
  const out = [...runs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Who is asking for a lobby, for seat selection only (never stored on the lobby). Your own runs are seated like
 *  anyone else's (owner 2026-09-30), so there is no `excludeOwnerId`. */
export interface LobbySeatOptions {
  /** MATCHMAKING BAND (R-LOBBY-09, split early / late since R-LOBBY-13): draw recorded seats only from runs whose
   *  match score for the band (`matchScoreOf`: the band's early weight x EARLY + the rest x LATE) is inside it (an
   *  unscored run is inside every band), widening step by step (`bandSteps`) while the table cannot be filled. A band's
   *  OVERALL cap (R-LOBBY-15: Bronze 40, Silver 60, Gold 75 on the weighted strength) holds at every step and never
   *  widens. Null / absent = no band, exactly the selection of before. */
  strengthBand?: StrengthBand | null;
  /** Runs (by run key) that are NOT candidates for this table, as if they were not in the pool (2026-10-13,
   *  R-PRACTICE-RANK-01). The app passes the runs this session fetched only for ANOTHER rank's band (a Practice game
   *  set to another rank, or the player's rank before it changed): the pool keeps them (a saved game may be seated
   *  from them), but a table of this rank must draw from its own rank's sample, or a detour through a Practice game
   *  set to a lower rank would hand a rated lobby that rank's weaker runs. Absent / empty = every run is a
   *  candidate, the selection of before, seat for seat. */
  excludeRuns?: ReadonlySet<string>;
  /** SET-SCOPED BOTS (Practice's DEV set picker, owner 2026-10-26: "this would then just use the bot runs for that
   *  sandbox test environment"): seat NO recorded player run, only generated seats, each stamped with the lobby's set
   *  (`LobbySeatState.setId`) so its recording plays that set's pool. Absent / false = the selection of before. */
  setScopedBots?: boolean;
  /** OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): the table already picked at the ranked Play (`createLobbyTable`).
   *  `createLobbyRun` seats the player in it (`seatPlayerAtTable`) instead of picking a table; when it cannot (an
   *  opponent wears the picked hero, another seed or set) it picks the table the old way, so heroes stay unique.
   *  Ignored by `createRunLobby` itself and by Practice. */
  table?: RunLobby | null;
  /** UNRANKED (R-UNRANKED-02, R-UNRANKED-06): a trial table is a FREE FOR ALL. It seats Ranked runs and runs of any
   *  Unranked trial alike, in the seeded shuffle's order (`seatQueuePriority`), so the draw stays a pure function of the
   *  seed; every other rule (band, seat caps, tier limits, unique heroes, generated fill) is unchanged. Absent = a Ranked
   *  table (also Practice): it NEVER seats a run recorded in Unranked (R-UNRANKED-05). */
  preferUnranked?: { trialId?: string };
}

export function createRunLobby(seed: number, playerHeroId: string, rules: Partial<LobbyRules> = {}, setId?: SetId, opts: LobbySeatOptions = {}): RunLobby {
  return seatRunLobby(seed, playerHeroId, rules, setId, opts);
}

/**
 * OPPONENTS FIRST (owner 2026-10-31, R-RANKED-OPPONENTS-FIRST-01): "i want the players in ranked modes to get their
 * options technically after the opponents are chosen, so it forces more variety in hero selection". The ranked table,
 * picked BEFORE the player has a hero: the same selection as `createRunLobby` (band, owner cap, the shuffle, the
 * hybrid fill, the board probe), only no hero is reserved for the player, so every hero is open to the seats. The
 * player's seat is a placeholder (`heroId: ''`) until `seatPlayerAtTable` puts the picked hero in it. The caller rolls
 * the player's offer from the heroes this table leaves free (`lobbyTableHeroes`). Deterministic from the seed + pool,
 * like `createRunLobby`.
 */
export function createLobbyTable(seed: number, rules: Partial<LobbyRules> = {}, setId?: SetId, opts: LobbySeatOptions = {}): RunLobby {
  return { ...seatRunLobby(seed, null, rules, setId, opts), opponentsFirst: true };
}

/** The heroes the OPPONENT seats of a table wear (every seat but the player's). */
export function lobbyTableHeroes(table: Pick<RunLobby, 'seats'>): Set<string> {
  return new Set(table.seats.filter((s) => s.kind !== 'player').map((s) => s.heroId).filter((h) => h.length > 0));
}

/**
 * Put the picked hero in a table's player seat (OPPONENTS FIRST). A fresh copy, the table handed in is never touched.
 * Null when the table cannot take that hero: an opponent wears it (only possible when the offer had to be topped up
 * with held heroes) or the table is for another seed / set. The caller then seats the table the old way.
 */
export function seatPlayerAtTable(table: RunLobby, heroId: string, seed: number, setId?: SetId): RunLobby | null {
  if (table.seed !== seed || (table.setId ?? null) !== (setId ?? null) || !heroId) return null;
  if (lobbyTableHeroes(table).has(heroId)) return null;
  const me = table.seats[0];
  if (!me || me.kind !== 'player') return null;
  const seats = table.seats.map((s, i) => (i === 0
    ? { ...s, heroId, armor: seatStartingArmor({ kind: 'player', heroId }, table.rules) }
    : { ...s }));
  return {
    ...table, round: 1, seats, encounters: [], finished: false, rules: { ...table.rules },
    ...(table.poolAtStart ? { poolAtStart: { ...table.poolAtStart, ...(table.poolAtStart.band ? { band: { ...table.poolAtStart.band } } : {}) } } : {}),
    opponentsFirst: true,
  };
}

function seatRunLobby(seed: number, playerHeroId: string | null, rules: Partial<LobbyRules>, setId: SetId | undefined, opts: LobbySeatOptions): RunLobby {
  const r: LobbyRules = lobbyRulesOf(rules);
  // `playableHeroes` (not the raw roster): a `practiceOnly` hero is off PLAY mode, and a rival seat in a rated
  // lobby is play mode — a hero the owner has pulled for rework should not be driving boards that feed the
  // ladder. Practice keeps them. Already-recorded snapshots that carry such a heroId still replay; this only
  // governs newly GENERATED seats. With no player hero yet (OPPONENTS FIRST) every playable hero is open.
  const heroes = playableHeroes().filter((h) => h.id !== playerHeroId);
  const seats: LobbySeatState[] = [{
    id: 's0', label: 'You', heroId: playerHeroId ?? '', kind: 'player', seed,
    resolve: r.startingResolve, armor: playerHeroId ? seatStartingArmor({ kind: 'player', heroId: playerHeroId }, r) : r.startingArmor, alive: true,
  }];
  // Every seat must be able to FIELD A BOARD, or it silently sits rounds out and the table quietly shrinks —
  // measured at round 1, where a quarter of the fights never happened. Today's balance bot cannot play some
  // heroes at all (Disco Dan's turn-1 tier-locked Discovers leave it with nothing playable), so a hero whose
  // driver produces no round-1 board is skipped in favour of the next. Drivers are cached, so the probe costs
  // one build each and only at lobby creation.
  //
  // This is a BOT limitation, not a lobby rule: when a bot can play every hero, the skip simply stops firing.
  let picked = 0;
  // Handles must be unique across the table — two seats with one name reads as a rendering bug.
  const taken = new Set<string>(['you']);
  // EVERY seat whose driver we build, seated or not. The probe below caches a driver for candidates it then
  // rejects, and evicting only the seats that made it left those behind — a live driver already advanced to
  // round 1, kept for the rest of the session.
  const probed: LobbySeatState[] = [];
  /** Can this seat field a board? Cheap where the driver offers a cheap answer (see `SeatDriver.canFieldBoard`). */
  const canPlay = (seat: LobbySeatState): boolean => {
    probed.push(seat);
    const d = driverFor(seat, setId);
    if (d?.canFieldBoard) return d.canFieldBoard();
    return !!(d?.prepare(1) ?? d?.finalBoard?.());
  };

  // REAL PLAYER RUNS FIRST, ALWAYS, UP TO EVERY NON-PLAYER SEAT (owner call 2026-07-31, superseding both the
  // 2026-07-29 minority cap and the one-seat-per-author rule). The pool is small while set 2 is young — two
  // people playing together should be able to fill a whole table with each other's real runs, so a player may
  // hold several seats through DIFFERENT runs; only the exact same run never sits twice. When the pool can't
  // cover the table, bots take what's left. An explicit `rules.snapshotSeats` still pins a smaller mix (tests).
  //
  // A SEEDED SHUFFLE of the deterministically-ordered run list (owner 2026-09-13: "completely random"). Every
  // eligible run is equally likely to sit at any seat, and the draw is still a pure function of the lobby seed,
  // so a restored or replayed lobby is identical. This replaces the stride-7 walk of 2026-08-03, which was
  // never a distribution — it was a cheap "don't seat adjacent entries" that collapsed onto one run whenever
  // the pool size hit a multiple of 7 (#838) and let nearby seeds see near-identical tables. Fisher–Yates on
  // its own RNG stream (a tag distinct from the pairing / seat-combat mixes below) so this draw never moves
  // those.
  //
  // One filter on top of the shuffle (owner 2026-09-29, R-LOBBY-08), which does not weight the draw: one player
  // holds at most `MAX_SEATS_PER_PLAYER` seats ("so it's not literally like 7 of me always"). A run over the cap is
  // passed over for the next one in the shuffle, so every run of an under-cap player stays equally likely; when the
  // pool genuinely lacks enough players, generated seats fill the rest below, exactly as for an empty pool. YOUR OWN
  // runs are seated like anyone else's, under the same cap (owner 2026-09-30: "this is a problem - you should face your own boards too. you should also be able to occupy up to 4 of your own snapshots. please fix this").
  // Since 2026-11-16 (R-LOBBY-16) the cap is TWO, and a third seat only when the table cannot be filled at two each:
  // every band step is walked at two per player first, then again at three, before the band widens. A run passed
  // over only for the two-seat cap stays a candidate for that second walk; nothing else is ever reconsidered.
  // STRONG RUNS (R-LOBBY-17): at most two seated runs per strength tier (90-100, 80-89), hard.
  // `excludeRuns` is applied AFTER the shuffle, so without it the draw is the one of before, seat for seat.
  //
  // SNAPSHOT FALLBACK (owner 2026-12-12, R-LOBBY-FALLBACK-01, `SetDef.snapshotFallback`): a set with one seats its OWN
  // recorded games first (no `excludeRuns`: "favor all cascades snapshots"), then the fallback set's games inside the
  // named medal's band, never widened, then generated seats. Its own games are picked the way any set's are, then by
  // CLOSEST (owner 2026-12-14: "it should then start filtering the snapshots the same way outskirts does with
  // rank/strength etc but use \"closest snapshot\" if it cannot perfectly fit"): first the games inside the player's
  // band and its widenings, exactly as a set without a fallback; then, while the table is not full, the rest of its own
  // games, the one that misses the band by least first (`bandDistanceOf`; ties keep the seeded shuffle's order). So a
  // set with few games seats all of them, as before, and a set with many seats only games of the player's rank; no
  // switch has to be flipped in between. A set without a fallback takes none of these branches: the selection of
  // before, seat for seat.
  // A set-scoped bot table (Practice's DEV set picker) of a set WITH a fallback seats recorded games too: that picker
  // is how a set is played before it is live, and the fallback is what its table is meant to be tested with. Its
  // generated seats stay stamped with the set.
  //
  // BORROW (owner 2026-12-22, R-SEASON-04, `SetDef.borrowsNewest`): the same shape for a Season 1 place. Its own games as
  // above, then the NEWEST games of the season's other two places whose every board fits its tribes (`borrowableRuns`), whatever medal
  // they were played at: a strength score is a rank among its OWN place's games (R-SEASON-05), so another place's says
  // nothing about this table's medal (at most two runs of each strong tier still sit, R-LOBBY-17). Then generated seats, stamped with the place so they play its own five tribes.
  const fallback = snapshotFallbackOf(setId);
  const borrows = !!setId && !!SETS[setId]?.borrowsNewest;
  const fills = !!fallback || borrows;
  const noRecorded = !!opts.setScopedBots && !fills;
  const exclude = opts.excludeRuns?.size && !fills ? opts.excludeRuns : null;
  const shuffled = shuffleRuns(seatablePlayerRuns(undefined, setId), makeRng(seed ^ 0x2545f491));
  const unfiltered = exclude ? shuffled.filter((run) => !exclude.has(run.key)) : shuffled;
  // THE QUEUE (R-UNRANKED-05, owner 2026-12-02: "ranked should never seat unranked/trial boards ONLY ranked"): a Ranked
  // table drops every run recorded in Unranked; a trial table keeps every run, Ranked or any trial's (R-UNRANKED-06).
  // A pool with no Unranked run passes through unchanged, so a Ranked table is the selection of before, seat for seat.
  const available = seatableByQueue(unfiltered, opts.preferUnranked?.trialId ?? null);
  // The fallback set's runs: their own seeded shuffle (its own RNG tag, so the own-set draw never moves), the same queue rule.
  const fallbackBand = fallback ? STRENGTH_BANDS[fallback.rank] : null;
  const fallbackRuns = fallback && fallback.setId !== setId
    ? seatableByQueue(shuffleRuns(seatablePlayerRuns(undefined, fallback.setId), makeRng(seed ^ 0x6b43a9b5)), opts.preferUnranked?.trialId ?? null)
    : borrows ? borrowableRuns(seatableByQueue(shuffleRuns(seatablePlayerRuns(), makeRng(seed ^ 0x6b43a9b5)), opts.preferUnranked?.trialId ?? null), setId) : [];
  const seatsByOwner = new Map<string, number>();
  const maxSnapshotSeats = noRecorded ? 0 : Math.min(r.snapshotSeats ?? r.seatCount - 1, available.length + fallbackRuns.length);
  const tableFull = (): boolean => picked >= r.seatCount - 1 || seats.filter((x) => x.kind === 'snapshot').length >= maxSnapshotSeats;
  // THE MATCHMAKING BAND (R-LOBBY-09, owner 2026-09-30). The same shuffle, walked once per band step: first only the
  // runs inside the player's band (an unscored run is inside every band), then, while the table is not full, the
  // band widened by 10 on each capped side, until it is uncapped (a band with an overall cap, R-LOBBY-15, ends on the
  // cap alone instead: a run over the cap is outside every step). A run considered once is never reconsidered (a
  // run passed over for its hero, the cap or its recording stays passed over), so inside each step every run keeps
  // its equal chance. With no band this is one pass over the whole shuffle: the selection of before, seat for seat.
  const steps = bandSteps(opts.strengthBand ?? null);
  const considered = new Set<string>();
  const seatsByTier = STRENGTH_TIER_LIMITS.map(() => 0);
  let usedStep = 0;
  // Two walks: the set's own runs through its band steps, then (SNAPSHOT FALLBACK) the fallback set's runs through the
  // one fallback band. Owner caps, strength tiers, unique heroes and unique handles are counted across both.
  const walks: { runs: PlayerRun[]; steps: (StrengthBand | null)[]; own: boolean }[] = [{ runs: available, steps, own: true }];
  // CLOSEST (a fallback set under a band): its own games the band left out, nearest the band first. `sort` is stable,
  // so equally near games keep the shuffle's order and the draw stays a pure function of the seed.
  const ownBand = opts.strengthBand ?? null;
  if (fills && ownBand) {
    const near = available.map((run) => ({ run, d: bandDistanceOf(run, ownBand) })).sort((a, b) => (a.d === b.d ? 0 : a.d < b.d ? -1 : 1)).map((x) => x.run);
    walks.push({ runs: near, steps: [null], own: false });
  }
  if (fallbackRuns.length) walks.push({ runs: fallbackRuns, steps: [fallbackBand], own: false });
  for (const walk of walks) for (let step = 0; step < walk.steps.length && !tableFull(); step++) {
    const band = walk.steps[step]!;
    const available = walk.runs;
    // Nothing new inside the wider band: widening would add no candidate, so it is not counted.
    if (step > 0 && !available.some((run) => !considered.has(run.key) && runInStrengthBand(run, band))) continue;
    if (walk.own) usedStep = step;
    for (const ownerCap of [MAX_SEATS_PER_PLAYER, MAX_SEATS_PER_PLAYER_SHORT]) for (let i = 0; i < available.length && !tableFull(); i++) {
      const run = available[i]!;
      if (considered.has(run.key) || !runInStrengthBand(run, band)) continue;
      const owner = runOwnerOf(run);
      // Over the cap of THIS walk: at two, leave it for the three-seat walk; at three, it is out for good.
      if (owner && (seatsByOwner.get(owner) ?? 0) >= ownerCap) { if (ownerCap >= MAX_SEATS_PER_PLAYER_SHORT) considered.add(run.key); continue; }
      considered.add(run.key);
      const tier = strengthSeatTierOf(run.strength);
      if (tier >= 0 && seatsByTier[tier]! >= STRENGTH_TIER_LIMITS[tier]!.seats) continue; // a third strong run of its tier
      if (seats.some((x) => x.runKey === run.key)) continue; // never seat the same run twice
      // UNIQUE HEROES PER LOBBY (owner 2026-09-13): all eight seats — the player included — wear different
      // heroes. The hybrid loop below already skipped a held hero; snapshot seats now do too, so a second
      // player run on the same hero is passed over for the next eligible run in the shuffle.
      if (seats.some((x) => x.heroId === run.heroId)) continue;
      // A real author's name when the run has one; otherwise a generated handle. 142 of the pool's 664 boards
      // carry no author, and labelling those "run 1534" leaked the seed and read as debug output. An author
      // holding SEVERAL seats gets an ADJECTIVE prefix ("Sneaky Orangez", "Groovy Orangez") rather than the old
      // "Orangez (2)" numbering, which read as a rendering bug (owner ask 2026-08-24).
      let label = run.author && run.author !== 'anon' ? run.author : uniqueHandleFor(handleKeyOf(run.key), taken);
      if (taken.has(label.toLowerCase())) label = adjectiveHandle(label, handleKeyOf(run.key), taken);
      const seat: LobbySeatState = {
        id: `s${picked + 1}`,
        label,
        heroId: run.heroId,
        kind: 'snapshot',
        runKey: run.key,
        seed: seed * 1000 + picked + 1,
        resolve: r.startingResolve,
        armor: seatStartingArmor({ kind: 'snapshot', heroId: run.heroId }, r), // the hero's own Armor (owner 2026-10-17)
        alive: true,
        ...(run.cosmetics ? { cosmetics: run.cosmetics } : {}),
      };
      if (!canPlay(seat)) continue; // no round-1 board — skip rather than seat a ghost
      taken.add(seat.label.toLowerCase());
      seats.push(seat);
      if (owner) seatsByOwner.set(owner, (seatsByOwner.get(owner) ?? 0) + 1);
      if (tier >= 0) seatsByTier[tier]!++;
      picked++;
    }
  }

  for (let offset = 0; picked < r.seatCount - 1 && offset < heroes.length * 2; offset++) {
    const hero = heroes[(seed + offset) % heroes.length]!;
    if (seats.some((x) => x.heroId === hero.id)) continue;
    const seat: LobbySeatState = {
      id: `s${picked + 1}`,
      // A HANDLE, not the hero's name. "Nadja" read as scenery and made the real snapshot seats obvious by
      // contrast, since those carry a player's actual name; the hero is still visible in the seat's portrait.
      label: uniqueHandleFor(handleKeyOf(`${seed}|${hero.id}|${picked}`), taken),
      heroId: hero.id,
      // Hybrid by default (owner call): a recorded run for authenticity, handed to a live bot when it runs dry.
      kind: 'hybrid',
      seed: seed * 1000 + picked + 1,
      resolve: r.startingResolve,
      armor: seatStartingArmor({ kind: 'hybrid', heroId: hero.id }, r), // the hero's own Armor (owner 2026-10-17)
      alive: true,
      // SET-SCOPED BOTS: the seat's recording plays the lobby's set (Practice's DEV set picker).
      ...((opts.setScopedBots || borrows) && setId ? { setId } : {}),
    };
    if (!canPlay(seat)) continue; // this hero can't be driven — try the next
    taken.add(seat.label.toLowerCase());
    seats.push(seat);
    picked++;
  }
  // The probe above advanced live drivers to round 1; drop them so the lobby starts every seat clean. Every
  // PROBED seat, not just the seated ones — a rejected candidate's driver is cached too.
  resetLobbyDrivers(probed);
  const lobby: RunLobby = { version: 1, seed, setId, round: 1, seats, encounters: [], finished: false, rules: r, poolAtStart: lobbyPoolStatsOf(OPPONENT_POOL, setId, available.length) };
  if (opts.strengthBand && lobby.poolAtStart) lobby.poolAtStart.band = { requested: { ...opts.strengthBand }, used: steps[usedStep] ?? null, widenings: usedStep };
  if (lobbyAllGenerated(lobby)) lobby.unrated = 'all-generated';
  return lobby;
}

/** Deterministic pairing over the living seats. Mirrors `pairSeats` but on the serializable shape. */
/** You may not face the same seat again within this many rounds (owner rule 2026-07-29). */
export const NO_REPEAT_ROUNDS = 3;

/**
 * Pairing for one round: a seeded shuffle, then a greedy pass that prefers the opponent you have met least
 * often and least recently.
 *
 * The hard rule is the recency one: **you never face the same seat within 3 rounds** — unless the table is too
 * small to avoid it. That exception is why it's a preference layered over a fallback rather than a filter: once
 * the lobby is down to a top 4 (or a final 2), every legal opponent is someone you just fought, and a rule that
 * refuses to pair them would deadlock the round. So a seat inside the window is scored as heavily penalised but
 * still selectable, and it only gets picked when nothing else is left.
 */
export function pairRunLobby(lobby: RunLobby): { pairs: [LobbySeatState, LobbySeatState][]; bye: LobbySeatState | null } {
  const rng = makeRng(lobby.seed ^ (lobby.round * 0x9e3779b9));
  const pool = lobby.seats.filter((s) => s.alive);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  const met = new Map<string, number>();
  const lastMet = new Map<string, number>();
  for (const e of lobby.encounters) {
    if (e.bye) continue; // a bye is not a meeting
    for (const k of [`${e.a}|${e.b}`, `${e.b}|${e.a}`]) {
      met.set(k, (met.get(k) ?? 0) + 1);
      lastMet.set(k, Math.max(lastMet.get(k) ?? 0, e.round));
    }
  }
  const cost = (a: LobbySeatState, b: LobbySeatState): number => {
    const key = `${a.id}|${b.id}`;
    const since = lobby.round - (lastMet.get(key) ?? -Infinity);
    // Inside the no-repeat window: a huge penalty, not a ban — a top-4 table has no other option.
    const recent = since < NO_REPEAT_ROUNDS ? 1e6 * (NO_REPEAT_ROUNDS - since) : 0;
    return recent + (met.get(key) ?? 0) * 100 - Math.min(since, 99);
  };

  // EXHAUSTIVE matching, not a greedy pass. Greedy honours the no-repeat rule for whoever it happens to pair
  // FIRST and then strands the rest: measured on seed 6, s1 and s4 were forced into a rematch one round apart
  // while a violation-free arrangement of the same table existed. At 8 seats the whole search is ~105
  // pairings, so the optimal answer is simply cheap — and "unless there is no other option" then means exactly
  // that, rather than "unless the greedy order painted us into a corner".
  let bestPairs: [LobbySeatState, LobbySeatState][] = [];
  let bestCost = Infinity;
  const search = (rest: LobbySeatState[], acc: [LobbySeatState, LobbySeatState][], total: number): void => {
    if (total >= bestCost) return; // branch can't beat what we have
    if (rest.length < 2) {
      bestCost = total;
      bestPairs = [...acc];
      return;
    }
    const [head, ...others] = rest;
    for (let i = 0; i < others.length; i++) {
      const partner = others[i]!;
      acc.push([head!, partner]);
      search(others.filter((_, j) => j !== i), acc, total + cost(head!, partner));
      acc.pop();
    }
  };
  // The bye (odd count) is chosen WITH the pairing, not before it. It used to be decided first, purely by
  // fewest-byes with an id tiebreak, "so the search only ever sees an even table" — but at 3 alive the bye IS
  // the pairing: once bye counts even out, the id tiebreak can bye the same seat twice running, forcing the
  // other two into a back-to-back rematch the 1e6 no-repeat penalty never got to veto (owner report
  // 2026-07-31 — Mike fought the same seat two rounds straight at a 3-alive table). So every candidate bye is
  // tried, its remaining field searched, and the combined score decides. Bye fairness stays in as a mid-weight
  // term: heavier than the meeting-count/recency preferences (100 / ≤99) so the ghost round still rotates when
  // pairings are equally fresh, far lighter than the no-repeat penalty (1e6) so it can never force a rematch.
  // ── WHO MAY HOLD THE BYE (owner rule 2026-08-04) ─────────────────────────────────────────────────────
  // The bye is a GHOST FIGHT, and a ghost is a dead seat's old board — usually softer than a live opponent at
  // this stage of the climb, so it is a favour. Handing it to the leaders rewards the seats least in need of
  // help. Only the BOTTOM THREE alive seats may take it: with 5 alive, 1st and 2nd never face a ghost.
  //
  // Standing is Resolve+Armor descending — the same order the lobby rail ranks seats by, so "bottom 3" means
  // on screen what it means here. Ties break on seat id so the choice stays deterministic (a lobby must replay
  // identically). At 3 or fewer alive every seat is in the bottom three and the rule stops binding, which is
  // the honest reading of it rather than a special case.
  const BYE_ELIGIBLE_FROM_BOTTOM = 3;
  const standing = [...pool].sort(
    (a, b) => (b.resolve + b.armor) - (a.resolve + a.armor) || a.id.localeCompare(b.id),
  );
  const byeEligible = new Set(standing.slice(-BYE_ELIGIBLE_FROM_BOTTOM).map((x) => x.id));

  const byeCount = new Map<string, number>();
  for (const e of lobby.encounters) if (e.bye) byeCount.set(e.bye, (byeCount.get(e.bye) ?? 0) + 1);
  if (pool.length % 2 === 1) {
    let bestTotal = Infinity;
    let byePairs: [LobbySeatState, LobbySeatState][] = [];
    let bye: LobbySeatState | null = null;
    // Candidates in fairness order + strict `<` below ⇒ exact ties still fall to the fairest candidate.
    // Fairness order, but only among the seats ALLOWED to take a bye. `byeEligible` can never be empty (it is
    // the last min(3, pool.length) of a non-empty odd pool), so there is always a candidate.
    const candidates = [...pool]
      .filter((x) => byeEligible.has(x.id))
      .sort((a, b) => (byeCount.get(a.id) ?? 0) - (byeCount.get(b.id) ?? 0) || a.id.localeCompare(b.id));
    for (const cand of candidates) {
      bestPairs = [];
      bestCost = Infinity;
      search(pool.filter((x) => x.id !== cand.id), [], 0);
      // A bye whose ghost can only be a rematch (the candidate just fought / eliminated the only ghost on offer)
      // costs as much as a live rematch, so another eligible seat takes the bye instead (owner 2026-09-19).
      const g = ghostFor(lobby, cand.id);
      const ghostRematch = g && ghostIsRematch(lobby, cand.id, g.seat) ? 1e6 : 0;
      const total = bestCost + (byeCount.get(cand.id) ?? 0) * 10_000 + ghostRematch;
      if (total < bestTotal) { bestTotal = total; byePairs = bestPairs; bye = cand; }
    }
    return { pairs: byePairs, bye };
  }
  search(pool, [], 0);
  return { pairs: bestPairs, bye: null };
}

/**
 * The GHOST a seat faces when the living count is odd (owner rule 2026-07-29).
 *
 * Sitting the odd seat out was a free round — it took no damage and dealt none, which at 7, 5 and 3 alive is a
 * meaningful and arbitrary advantage. Instead it fights the most recently eliminated seat's board **from the
 * round that seat died**, so the ghost is a real board at a real point in its climb rather than a synthetic
 * filler. Damage applies to the living seat normally; the ghost is already out and takes nothing.
 *
 * Returns `null` only before the first elimination, when there is no ghost to raise — the odd seat then genuinely
 * sits out. In an 8-seat lobby that can't happen, since the count is only odd after someone has died.
 */
export function ghostFor(lobby: RunLobby, forSeatId?: string): { seat: LobbySeatState; board: PreparedBoard } | null {
  const fallen = lobby.seats
    // Strictly BEFORE this round: the pairs and the bye resolve simultaneously, so a seat knocked out in this
    // very round hasn't fallen yet from the bye's point of view — raising it as its own round's ghost would be
    // fighting someone who is still, as far as this round is concerned, alive.
    .filter((x) => !x.alive && x.eliminatedRound !== undefined && x.eliminatedRound < lobby.round)
    .sort((a, b) => (b.eliminatedRound ?? 0) - (a.eliminatedRound ?? 0));
  // NO GHOST REMATCH (owner report 2026-09-19, the Hearthstone rule): the bye holder never faces the ghost of the
  // seat it fought LAST round — which at a 3-alive table is exactly the seat it just eliminated. Such a ghost is
  // passed over for the next most recently fallen one; only when every ghost is a rematch (one dead seat, and the
  // bye holder killed it) does the most recent stand, and `pairRunLobby` then steers the bye elsewhere.
  const pick = (skipRematch: boolean): { seat: LobbySeatState; board: PreparedBoard } | null => {
    for (const seat of fallen) {
      if (skipRematch && forSeatId && ghostIsRematch(lobby, forSeatId, seat)) continue;
      const d = driverFor(seat, lobby.setId);
      // The board it had the round it DIED — not its final recorded board, and not a fresh one for this round.
      const board = d?.prepare(seat.eliminatedRound!) ?? d?.finalBoard?.() ?? null;
      if (board) return { seat, board };
    }
    return null;
  };
  return pick(true) ?? pick(false);
}

/** Would `seatId` facing `ghost` be a rematch? True when the two met last round (a live fight or a ghost fight),
 *  or when `seatId` is the seat that eliminated `ghost` (the fight in the round the ghost died). */
export function ghostIsRematch(lobby: RunLobby, seatId: string, ghost: LobbySeatState): boolean {
  return lobby.encounters.some((e) => {
    const between = (e.a === seatId && e.b === ghost.id) || (e.b === seatId && e.a === ghost.id);
    if (!between) return false;
    return e.round === lobby.round - 1 || e.round === ghost.eliminatedRound;
  });
}

/** Who the player faces this round, and the board they bring. `null` = the player has a bye. */
export function playerOpponent(lobby: RunLobby): { seat: LobbySeatState; board: PreparedBoard; ghost?: boolean } | null {
  const forced = lobby.forcedOpponent;
  if (forced && forced.round === lobby.round) {
    const seat = lobby.seats.find((x) => x.id === forced.seatId);
    // Round 1 (nothing fielded yet) still names the opponent, on an empty board.
    return seat ? { seat, board: seatBoardThisRound(lobby, seat) ?? { minions: [], tier: 1 } } : null;
  }
  const { pairs, bye } = pairRunLobby(lobby);
  const pair = pairs.find(([a, b]) => a.id === 's0' || b.id === 's0');
  if (!pair) {
    // Holding the bye: face the most recently fallen seat's board instead of sitting the round out.
    if (bye?.id !== 's0') return null;
    const g = ghostFor(lobby, 's0');
    return g ? { seat: g.seat, board: g.board, ghost: true } : null;
  }
  const foe = pair[0].id === 's0' ? pair[1] : pair[0];
  const board = seatBoardThisRound(lobby, foe);
  if (board) return { seat: foe, board };
  // THE PAIRED FOE FIELDS NOTHING (bug 2026-09-28: a Mimic seat whose recording was empty). Returning null here
  // used to send the reducer to an ordinary pool board while `settleRunLobbyRound` still charged and credited
  // the paired seat, so the log could name a seat "who knocked you out" that never fought you. The player now
  // faces the most recently fallen seat's ghost instead, exactly as on a bye, and the settle records THAT
  // fight. Before anyone has fallen there is no ghost: null, and the round is a sit-out for both seats.
  const g = ghostFor(lobby, 's0');
  return g ? { seat: g.seat, board: g.board, ghost: true } : null;
}

/** The board a seat brings this round: its board for the round, else the last one it has. */
export function seatBoardThisRound(lobby: RunLobby, seat: LobbySeatState): PreparedBoard | null {
  const d = driverFor(seat, lobby.setId);
  return d?.prepare(lobby.round) ?? d?.finalBoard?.() ?? null;
}

/**
 * THE EMOTES A SEAT REPLAYS THIS ROUND (owner 2026-10-13): the recorded emotes of `phase` on the board this seat
 * fields this round, in time order, each with its offset into the phase. Only a seat driven by a REAL player's
 * recording can say anything (bots, generated, hybrid and authored seats never emote), only while it stands, and only
 * from the board recorded FOR this round (a recording served past its end stays quiet, `emoteScheduleOf`). Never asks
 * a non-player driver for a board, so it is cheap: a snapshot seat's board is a lookup into its recording.
 */
export function seatEmoteSchedule(lobby: RunLobby, seatId: string, phase: EmotePhase): RecordedEmote[] {
  const seat = lobby.seats.find((s) => s.id === seatId);
  if (!seat || seat.kind !== 'snapshot' || !seat.alive) return [];
  const d = driverFor(seat, lobby.setId);
  if (!d?.realPlayer) return [];
  return emoteScheduleOf(d.prepare(lobby.round)?.snapshot, lobby.round, phase);
}

/** Apply damage through Armor then Resolve. Exported as `hitSeat` so the balance bot's self-play lobby charges
 *  its seats through the one function the shipped table uses (B1, 2026-09-15). */
export function hitSeat(seat: Pick<LobbySeatState, 'armor' | 'resolve'>, amount: number): void {
  const left = Math.max(0, amount);
  const fromArmor = Math.min(seat.armor, left);
  seat.armor -= fromArmor;
  seat.resolve -= left - fromArmor;
}

/**
 * Settle one lobby round from the PLAYER's already-resolved combat, then resolve every other pairing.
 *
 * The player's fight is authoritative and already happened (the reducer ran it, the UI replayed it), so its two
 * damage numbers are read straight off that one result — never re-simulated. Combat is not symmetric (measured:
 * the winner flips 22% of the time when the sides are swapped), so a second resolve would contradict what the
 * player just watched.
 */
/**
 * Read a prepared board as scouting intel.
 *
 * The dominant tribe is counted off the BODIES rather than taken from the snapshot's `tribes` field: that field
 * is the run's five ACTIVE tribes (what the shop could offer), which is a different question from what the
 * board in front of you is actually made of. A Dragon run holding six Beasts reads as Beasts here, correctly.
 */
export function boardIntel(board: PreparedBoard, round: number): SeatIntel {
  const counts = new Map<Tribe, number>();
  for (const m of board.minions) {
    const def = CARD_INDEX[m.cardId];
    if (!def) continue;
    for (const t of [def.tribe, def.tribe2]) {
      if (!t || t === 'neutral') continue; // neutral is the absence of a tribe, not a tribe to lead with
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  let topTribe: Tribe | undefined;
  let best = 0;
  for (const [t, n] of counts) if (n > best) { best = n; topTribe = t; }
  // Quests/runes ride on the captured snapshot already (they are what makes a served board reproduce its
  // modifiers in combat) — surfacing them costs nothing but the passthrough.
  const quests = board.snapshot?.quests ?? [];
  const runes = board.snapshot?.runes ?? [];
  const runeLive = runes.length ? runeLiveStateOfSnapshot(board.snapshot) : {};
  return {
    tier: board.tier, triples: board.snapshot?.triples ?? 0, topTribe, round,
    ...(topTribe ? { topTribeCount: best } : {}),
    ...(quests.length ? { quests } : {}),
    ...(runes.length ? { runes } : {}),
    ...(Object.keys(runeLive).length ? { runeLive } : {}),
    ...(runes.length && board.snapshot?.firstSpellThisTurnId ? { firstSpellId: board.snapshot.firstSpellThisTurnId } : {}),
    ...(board.snapshot?.ancient ? { ancient: { ...board.snapshot.ancient } } : {}),
    ...(board.snapshot?.rosslerFace ? { rosslerFace: board.snapshot.rosslerFace } : {}), // Rossler's face art on the scout card
  };
}

/**
 * THE SCOUT CARD'S INTEL FOR A SEAT, AS OF THE ROUND THE VIEWER IS IN (owner bug 2026-10-15: "shop tier here is
 * incorrect please fix this", R-LOBBY-SCOUT-01).
 *
 * `seat.intel` is what settle RECORDED, and it is stale twice over: it is the board of the round that just closed
 * (one round behind the shop the viewer is in), and a seat's fight against the PLAYER never writes it at all, so the
 * seat you fought last keeps an even older read (or none). The imminent foe's card already read its CURRENT board
 * (`playerOpponent`), so two seats on one rail answered "what tier are they on" from different rounds.
 *
 * This reads the board the seat brings THIS round, through the same driver request the round itself makes, so it is
 * exactly what the foe's card shows when that seat comes up. For every seat a live lobby holds (`snapshot`,
 * `hybrid`, `authored`) that request is a lookup into an already-built recording (the shop phase warms the drivers,
 * `warmLobbySeat`). A live `bot` seat (balance self-play only) would ADVANCE its run to answer, so it keeps the
 * recorded read, as does the player's seat (the UI reads your own run), and so does a recorded seat this client cannot
 * resolve to its real run (its stand-in's board is not that player's). A fallen seat shows the board it fell with.
 * `seat.intel` itself is untouched: the production bots' scouting reads it as recorded at settle.
 */
export function seatScoutIntel(lobby: RunLobby, seat: LobbySeatState): SeatIntel | undefined {
  if (seat.kind === 'player' || seat.kind === 'bot') return seat.intel;
  const d = driverFor(seat, lobby.setId);
  // A recorded seat whose run this client does not hold (a spectator's pool, a restored game on another device)
  // is driven by a generated stand-in: its board is not that player's, so the recorded read is the honest one.
  if (!d || (seat.kind === 'snapshot' && !d.realPlayer)) return seat.intel;
  const round = seat.alive ? lobby.round : (seat.eliminatedRound ?? lobby.round);
  const board = d.prepare(round) ?? d.finalBoard?.() ?? null;
  return board ? boardIntel(board, round) : seat.intel;
}

/** One past fight from a seat's point of view — the rail's "last 3 results" list. */
export interface SeatResult {
  round: number;
  foeLabel: string;
  /** The foe's hero id, so the rail's scout card can show their PORTRAIT rather than just a name. */
  foeHeroId: string;
  /** The foe's seat id (skins v1: the scout card's foe portrait wears THAT seat's recorded skin). */
  foeId: string;
  outcome: CombatOutcome;
  dealt: number;
  taken: number;
}

/**
 * The last `n` fights this seat actually FOUGHT, newest first.
 *
 * Byes and couldn't-field-a-board rounds are filtered out: `fought: false` exists precisely because a 0-damage
 * draw and a seat that never showed up are indistinguishable otherwise, and listing the latter as a result
 * would read as a stalemate that never happened.
 */
export function seatResults(lobby: RunLobby, seatId: string, n = 3): SeatResult[] {
  const seatOf = (id: string) => lobby.seats.find((s) => s.id === id);
  const out: SeatResult[] = [];
  for (let i = lobby.encounters.length - 1; i >= 0 && out.length < n; i--) {
    const e = lobby.encounters[i]!;
    if (!e.fought || (e.a !== seatId && e.b !== seatId)) continue;
    const isA = e.a === seatId;
    const foe = seatOf(isA ? e.b : e.a);
    out.push({
      round: e.round,
      foeLabel: foe?.label ?? (isA ? e.b : e.a),
      foeHeroId: foe?.heroId ?? '',
      foeId: foe?.id ?? (isA ? e.b : e.a),
      // `outcome` is written from A's side, so B reads it inverted.
      outcome: isA ? e.outcome : (e.outcome === 'win' ? 'lose' : e.outcome === 'lose' ? 'win' : 'draw'),
      dealt: isA ? e.damageToB : e.damageToA,
      taken: isA ? e.damageToA : e.damageToB,
    });
  }
  return out;
}

/**
 * How much Resolve+Armor the PLAYER's seat loses this round.
 *
 * COMBAT DAMAGE ONLY, capped by the round's `lossDamageCap` — nothing else touches the player's health (owner
 * ruling 2026-08-04: "players should only take dmg from combat dmg"). Stall pressure, a per-round extra hit
 * every loser used to take once the table went several rounds without an elimination, was REMOVED with that
 * ruling; `maxRounds` remains the stalemate backstop.
 *
 * Kept as a function rather than inlined because it is the SINGLE answer the HUD and the settle both read —
 * the two diverging is exactly what produced "I had 13 hp and it said I took 11 but I died".
 */
export function playerLossDamage(lobby: Pick<RunLobby, 'rules' | 'round' | 'seats'>, result: CombatResult): number {
  if (result.result === 'win') return 0;
  return Math.min(roundLossCap(lobby.rules, lobby.round, seatsAliveOf(lobby)), result.playerDamage);
}

export function settleRunLobbyRound(lobby: RunLobby, playerResult: CombatResult): RunLobby {
  if (lobby.finished) return lobby;
  const { pairs, bye } = pairRunLobby(lobby);
  const rng = makeRng(lobby.seed ^ (lobby.round * 0x51ed270b));
  const eliminated: LobbySeatState[] = [];
  const hpBefore = new Map(lobby.seats.map((s) => [s.id, s.armor + s.resolve]));
  const cap = roundLossCap(lobby.rules, lobby.round, seatsAliveOf(lobby)); // seats alive entering the round (R-LOSS-CAP-LIFT-01)
  // PRACTICE-BOT tables hit harder seat-to-seat (owner ask 2026-08-25). Read off the seats themselves - stamped
  // by `createPracticeBotLobby` - so the signature stays put and every other lobby (rated, practice-vs-players,
  // tutorial) keeps a multiplier of exactly 1.
  //
  // Prefers `botSeatDamageMult` (the PACING dial, difficulty-independent) and falls back to `botDamageMult`
  // (the DIFFICULTY dial) so a practice run saved before they were split keeps resolving as it did.
  // The set pool every seat fight draws its random picks from (the lobby's pinned set, never a Practice tribe
  // narrowing: the seats use the full set, owner 2026-09-27).
  const poolIds = poolFor(setIdOf({ setId: lobby.setId })).all.map((c) => c.id);
  const botSeat = lobby.seats.find((s) => s.botSeatDamageMult ?? s.botDamageMult);
  const seatDamageMult = botSeat?.botSeatDamageMult ?? botSeat?.botDamageMult ?? 1;

  // A seat about to fight has its whole recording from here on, so the save that follows holds it (R-LOBBY-SERVE-01).
  // Normally the opening Shop's idle slices finished it long ago and this does nothing.
  for (const s of lobby.seats) if (s.alive && s.kind !== 'player') driverFor(s, lobby.setId)?.build?.(() => true);

  for (const [a, b] of pairs) {
    const playerSide = a.id === 's0' ? a : b.id === 's0' ? b : null;
    let outcome: CombatOutcome;
    let dmgToA: number;
    let dmgToB: number;

    if (playerSide && !seatBoardThisRound(lobby, a.id === 's0' ? b : a)) {
      // The player's paired foe fielded NO board, so the player did not fight it (`playerOpponent` served a
      // ghost stand-in, or nothing before the first knockout). The pairing is a sit-out for both, exactly like
      // a boardless seat-vs-seat pair: the foe is neither charged nor credited. When a ghost stood in, the
      // player's real fight is recorded against THAT seat, the same row as a bye's ghost fight, so the log,
      // the knockout attribution and the fight ledger all name the board the player actually faced.
      lobby.encounters.push({ round: lobby.round, a: a.id, b: b.id, outcome: 'draw', damageToA: 0, damageToB: 0, fought: false });
      const me = playerSide;
      const ghost = ghostFor(lobby, 's0');
      if (ghost) {
        const dmg = Math.min(cap, playerResult.playerDamage);
        hitSeat(me, dmg);
        knockOutIfDead(me, lobby.round, eliminated);
        lobby.encounters.push({
          round: lobby.round, a: me.id, b: ghost.seat.id, outcome: playerResult.result,
          damageToA: dmg, damageToB: 0, bye: me.id, fought: true, standInFor: (a.id === 's0' ? b : a).id,
        });
      }
      continue;
    }

    if (playerSide) {
      // The player's own fight — already resolved. `playerResult` is from the PLAYER's perspective.
      const foeIsB = b.id !== 's0';
      const playerDmg = Math.min(cap, playerResult.playerDamage);
      const foeDmg = Math.min(cap, playerResult.enemyDamage ?? 0);
      outcome = foeIsB ? playerResult.result : (playerResult.result === 'win' ? 'lose' : playerResult.result === 'lose' ? 'win' : 'draw');
      dmgToA = foeIsB ? playerDmg : foeDmg;
      dmgToB = foeIsB ? foeDmg : playerDmg;
    } else {
      const boardA = driverFor(a, lobby.setId)?.prepare(lobby.round) ?? driverFor(a, lobby.setId)?.finalBoard?.() ?? null;
      const boardB = driverFor(b, lobby.setId)?.prepare(lobby.round) ?? driverFor(b, lobby.setId)?.finalBoard?.() ?? null;
      // Free intel: these boards are already built for the fight, so reading them costs nothing extra.
      if (boardA) a.intel = boardIntel(boardA, lobby.round);
      if (boardB) b.intel = boardIntel(boardB, lobby.round);
      if (!boardA || !boardB) {
        lobby.encounters.push({ round: lobby.round, a: a.id, b: b.id, outcome: 'draw', damageToA: 0, damageToB: 0, fought: false });
        continue;
      }
      // FULL SIDES, not a bare tier (owner ruling 2026-10-07: "is a significant issue that needs to be fixed"): both
      // seats fight through `seatCombatSide`, the builder the player's own lobby fight uses, so their runes,
      // quests, scalers and banked next-combat spells apply here exactly as they would against the player.
      const sideA = seatCombatSide(boardA, lobby.round, poolIds);
      const sideB = seatCombatSide(boardB, lobby.round, poolIds);
      const r = simulate(sideA.minions, sideB.minions, rng, CARD_INDEX, sideA.state, sideB.state);
      outcome = r.result;
      // The SAME difficulty multiplier the player's fight uses (see `practiceBotDamageMult`). Applied to
      // seat-vs-seat too, or the bot table whittles itself down at the old trickle rate and a WINNING player
      // waits ~25 rounds for seven identical-board seats to eliminate each other (owner ask 2026-08-25).
      // The round cap is the PLAYER's protection (how much one loss may cost a human); a bot-vs-bot fight has
      // nobody to protect, and honouring it there was the real brake on the table thinning out — so a bot table
      // resolves its own fights UNCAPPED.
      const seatCap = seatDamageMult > 1 ? Infinity : cap;
      dmgToA = Math.min(seatCap, Math.round(r.playerDamage * seatDamageMult));
      dmgToB = Math.min(seatCap, Math.round((r.enemyDamage ?? 0) * seatDamageMult));
    }

    if (a.invulnerable) dmgToA = 0;
    if (b.invulnerable) dmgToB = 0;
    hitSeat(a, dmgToA);
    hitSeat(b, dmgToB);
    for (const [seat, taken, dealt] of [[a, dmgToA, dmgToB], [b, dmgToB, dmgToA]] as const) {
      driverFor(seat, lobby.setId)?.settle({
        round: lobby.round,
        outcome: seat.id === a.id ? outcome : (outcome === 'win' ? 'lose' : outcome === 'lose' ? 'win' : 'draw'),
        damageTaken: taken, damageDealt: dealt,
        seatResolve: seat.resolve, seatArmor: seat.armor,
      });
      knockOutIfDead(seat, lobby.round, eliminated);
    }
    lobby.encounters.push({ round: lobby.round, a: a.id, b: b.id, outcome, damageToA: dmgToA, damageToB: dmgToB, fought: true });
  }
  // THE ODD SEAT FIGHTS A GHOST rather than taking a free round. The player's own ghost fight was already
  // resolved by the reducer (it goes through `playerOpponent` like any other opponent), so only a NON-player
  // bye is resolved here. The ghost is already eliminated and settles nothing.
  if (bye) {
    const ghost = ghostFor(lobby, bye.id);
    const board = ghost ? ghost.board : null;
    const mine = bye.id === 's0' ? null : (driverFor(bye, lobby.setId)?.prepare(lobby.round) ?? driverFor(bye, lobby.setId)?.finalBoard?.() ?? null);
    if (bye.id !== 's0' && board && mine) {
      // Full sides here too (see the pair loop). The ghost's board is from the round it DIED, so its banks are
      // already spent (`snapshotBanksLive`): a ghost never re-casts its next-combat spells.
      const sideMine = seatCombatSide(mine, lobby.round, poolIds);
      const sideGhost = seatCombatSide(board, lobby.round, poolIds);
      const r = simulate(sideMine.minions, sideGhost.minions, rng, CARD_INDEX, sideMine.state, sideGhost.state);
      const dmg = Math.min(cap, r.playerDamage);
      hitSeat(bye, dmg);
      driverFor(bye, lobby.setId)?.settle({
        round: lobby.round, outcome: r.result, damageTaken: dmg, damageDealt: 0,
        seatResolve: bye.resolve, seatArmor: bye.armor,
      });
      knockOutIfDead(bye, lobby.round, eliminated);
      lobby.encounters.push({ round: lobby.round, a: bye.id, b: ghost!.seat.id, outcome: r.result, damageToA: dmg, damageToB: 0, bye: bye.id, fought: true });
    } else if (bye.id === 's0' && board) {
      // The PLAYER holds the bye: their ghost fight was already resolved by the reducer and is in
      // `playerResult`, so it settles from that rather than being re-simulated — the same one-fight-one-truth
      // rule as any other round. Without this the player took a free round whenever the count went odd.
      const dmg = Math.min(cap, playerResult.playerDamage);
      hitSeat(bye, dmg);
      knockOutIfDead(bye, lobby.round, eliminated);
      lobby.encounters.push({ round: lobby.round, a: bye.id, b: ghost!.seat.id, outcome: playerResult.result, damageToA: dmg, damageToB: 0, bye: bye.id, fought: true });
    } else {
      // No ghost yet (nobody has been eliminated) — a genuine sit-out.
      lobby.encounters.push({ round: lobby.round, a: bye.id, b: bye.id, outcome: 'draw', damageToA: 0, damageToB: 0, bye: bye.id, fought: false });
    }
  }

  // AUTHORED ATTRITION (tutorial): thin the table toward the scheduled opponent count for this round. Weakest
  // first (lowest total health, seat id as a deterministic tie-break) so the seats the player has actually
  // beaten are the ones that fall. Routed through the same `hit` + alive check as any other knockout, so the
  // rail, the placements and the elimination presentation all behave normally.
  const attrition = lobby.tutorialSeatsRemaining;
  if (attrition && attrition.length > 0) {
    const target = attrition[Math.min(lobby.round - 1, attrition.length - 1)]!;
    const opponents = () => lobby.seats.filter((s) => s.alive && s.id !== 's0');
    let living = opponents();
    while (living.length > target) {
      const weakest = [...living].sort((x, y) => (x.armor + x.resolve) - (y.armor + y.resolve) || x.id.localeCompare(y.id))[0]!;
      hitSeat(weakest, weakest.armor + weakest.resolve); // knock out through the normal damage path
      weakest.alive = false;
      weakest.eliminatedRound = lobby.round;
      eliminated.push(weakest);
      living = opponents();
    }
  }

  return closeRunLobbyRound(lobby, eliminated, hpBefore);
}

/** A seat at zero total is out: mark it and queue it for this round's placement. The ONE knockout test the
 *  table applies (exported for the balance bot's self-play lobby, B1 2026-09-15). */
export function knockOutIfDead(seat: LobbySeatState, round: number, eliminated: LobbySeatState[]): void {
  if (seat.alive && seat.armor + seat.resolve <= 0) {
    seat.alive = false;
    seat.eliminatedRound = round;
    eliminated.push(seat);
  }
}

/**
 * Close a round once every fight has been charged: the wipeout guard, shared placements for simultaneous
 * knockouts, the round advance and the finish test. Extracted from `settleRunLobbyRound` (balance bot B1,
 * 2026-09-15) so the self-play lobby — which resolves its fights elsewhere — ends its rounds by the same rules.
 * `hpBefore` is every seat's Resolve+Armor ENTERING the round (the wipeout tiebreak).
 */
export function closeRunLobbyRound(lobby: RunLobby, eliminated: LobbySeatState[], hpBefore: Map<string, number>): RunLobby {
  // Never leave a round with nobody standing (see `resolveRound`'s wipeout guard).
  if (eliminated.length > 0 && lobby.seats.every((s) => !s.alive)) {
    const winner = [...eliminated].sort((x, y) => (hpBefore.get(y.id) ?? 0) - (hpBefore.get(x.id) ?? 0) || x.id.localeCompare(y.id))[0]!;
    winner.alive = true;
    winner.eliminatedRound = undefined;
    eliminated.splice(eliminated.indexOf(winner), 1);
  }

  // Out together = the BEST place the tie covers (tie-up, R-LOBBY-TIE-UP-01).
  const remaining = lobby.seats.filter((s) => s.alive).length;
  for (const seat of eliminated) seat.placement = tiedKnockoutPlacement(remaining);
  lobby.round += 1;

  const living = lobby.seats.filter((s) => s.alive);
  if (living.length <= 1 || lobby.round > lobby.rules.maxRounds) {
    for (const s of living) s.placement = 1;
    lobby.finished = true;
  }
  return lobby;
}

/** Wins per seat id across every FOUGHT encounter (a win = you were the side that won that pairing). */
function seatWinCounts(lobby: RunLobby): Map<string, number> {
  const wins = new Map<string, number>();
  for (const s of lobby.seats) wins.set(s.id, 0);
  for (const e of lobby.encounters) {
    if (!e.fought) continue;
    const winner = e.outcome === 'win' ? e.a : e.outcome === 'lose' ? e.b : null;
    if (winner) wins.set(winner, (wins.get(winner) ?? 0) + 1);
  }
  return wins;
}

/**
 * Placement for an INVULNERABLE Practice player (owner bug 2026-08-24: "won but finished 8th").
 *
 * Practice's bots all field the same board each round, so bot-vs-bot draws and the table never eliminates
 * itself; the player, being invulnerable, is never eliminated either. So nobody earns an elimination placement
 * and the end screen fell back to "alive count" — i.e. dead last. Rank by ROUND-WINS instead — literally "how
 * many of these fights did you win" — so a run that beat the bots reads as 1st and a run that lost reads near
 * last. Competition ranking: 1 + the number of OTHER seats with strictly more wins than the player.
 */
export function practicePlayerPlacement(lobby: RunLobby): number {
  const wins = seatWinCounts(lobby);
  const mine = wins.get('s0') ?? 0;
  let ahead = 0;
  for (const s of lobby.seats) if (s.id !== 's0' && (wins.get(s.id) ?? 0) > mine) ahead++;
  return 1 + ahead;
}

/** The player's seat — always index 0. */
export const playerLobbySeat = (lobby: RunLobby): LobbySeatState => lobby.seats[0]!;

/** Is the player out? Their run ends when their seat does, whatever the lobby does afterwards. */
export const playerEliminated = (lobby: RunLobby): boolean => !playerLobbySeat(lobby).alive;

/** The board a lobby opponent brings this round — for the recruit-phase opponent preview. */
export function lobbyOpponentBoard(
  lobby: RunLobby,
): { seat: LobbySeatState; minions: BoardMinion[]; tier: number; snapshot?: BoardSnapshot } | null {
  const next = playerOpponent(lobby);
  return next
    ? { seat: next.seat, minions: next.board.minions, tier: next.board.tier, snapshot: next.board.snapshot }
    : null;
}

/**
 * PRACTICE OPPONENT RANK (owner 2026-10-13, R-PRACTICE-RANK-01): a Practice game whose setup picked a rank draws its
 * recorded seats from that medal's band, through the very selection a rated lobby of that medal uses (`createRunLobby`
 * with `strengthBand`: the band, its overall cap, the widening). `all` (and a config with no rank) is no band:
 * Practice as it always was. A band the caller passes explicitly wins. Every other mode is returned untouched.
 */
function practiceSeatOptions(mode: 'lobby' | 'practice', config: PracticeConfig | undefined, seatOpts: LobbySeatOptions | undefined): LobbySeatOptions | undefined {
  if (mode !== 'practice' || seatOpts?.strengthBand !== undefined) return seatOpts;
  const band = practiceStrengthBand(config?.rank);
  return band ? { ...seatOpts, strengthBand: band } : seatOpts;
}

/**
 * Start a run that is a seat in an 8-seat lobby: ordinary Ascent play, no course clock, and the run ends when
 * the player's SEAT is knocked out rather than after 17 rounds.
 */
export function createLobbyRun(
  seed: number, heroId: string, rules: Partial<LobbyRules> = {}, mode: 'lobby' | 'practice' = 'lobby',
  practiceConfig?: PracticeConfig, setId?: SetId, seatOpts?: LobbySeatOptions,
  /** `duos`: a DUOS-style run (`state.duos` + the Duos pool, exactly as `createRun(..., { duos: true })`). Only the
   *  Scene Builder's Duos toggle asks for it (DEV, R-SB-DUOS-01); every real Duos run is a Versus run.
   *  `ancients`: overrides the Ancients RELEASE SWITCH for this run (R-ANCIENTS-RELEASE-01). Absent = the switch
   *  (`ancientsLive()`), read here once and pinned on the run. The Scene Builder passes `false` and applies its own toggle. */
  runOpts?: { duos?: boolean; ancients?: boolean; trialId?: string },
): RunState {
  // PRACTICE is a lobby too since 2026-07-31 — same 8 seats, same recorded opponents (reads the shared pool;
  // writes nothing back), same flow. Its extra rules (invulnerability, the round-15 curtain, the shop-timer
  // multiplier) all key off `mode === 'practice'` downstream. Practice OPTIONS (2026-08-24) refine that: bot
  // opponents replace recorded ones, and `health: 'normal'` turns off the invulnerability + curtain.
  // `setId` (optional) pins the run to a specific card set — the Scene Builder plays an unreleased set this
  // way. Omitted = the live set, exactly as `createRun` defaults it.
  // PRACTICE TRIBES (owner 2026-09-27): picked tribes replace the run's seeded tribe roll, so the pool, shop,
  // Discovers, spells, runes and quests all follow them. None picked (Normal) = the usual roll.
  // PRACTICE'S DEV SET PICKER (owner 2026-10-26): a Practice config may name the set to play (`practiceSetOf`); an
  // explicit `setId` argument (the Scene Builder) still wins. Pinned exactly like the default, so `poolOf(state)`
  // returns it for the whole run, replays included. The global switch (`activeSet()`) is never touched.
  // AN UNRANKED TRIAL (R-UNRANKED-01): a lobby game at the trial's location, under the trial's rift, that moves no rank.
  const trial = mode === 'lobby' ? trialById(runOpts?.trialId) : null;
  const pinnedSet = setId ?? trial?.setId ?? (mode === 'practice' ? practiceSetOf(practiceConfig) : liveSetFor(seed)); // the place this seed rolls (R-SEASON-02)
  // Every seat starts with the trial's rift Armor too (Summit +10), so both sides of every fight stay equal.
  const trialRules: Partial<LobbyRules> = trial && trialSeatBonusArmor(trial) > 0 ? { ...rules, seatBonusArmor: trialSeatBonusArmor(trial) } : rules;
  // A Practice game on a set that is NOT the live one: recorded player runs belong to their own set, so the table is
  // GENERATED seats that play this set's pool (`setScopedBots`), never recorded snapshots. The authored-bot table
  // (`opponents: 'bots'`, the Scene Builder's) is left as it is. Only a set picked ON THE CONFIG counts: an explicit
  // `setId` argument (the Scene Builder, tests seating another set's recorded runs) keeps the table of before.
  const devSet = mode === 'practice' && setId === undefined && !liveSets().some((s) => s.id === pinnedSet);
  const picked = mode === 'practice' && practiceConfig ? normalizePracticeTribes(practiceConfig.tribes, pinnedSet) : [];
  // ANCIENTS (R-ANCIENTS-RELEASE-01): the release switch is read HERE, at creation, and pinned on the run.
  const createOpts = runOpts?.duos || trial ? { ...(runOpts?.duos ? { duos: true } : {}), ...(trial && !trial.rankedTable ? { rift: trial.rift ?? null } : {}) } : undefined; // the standard Unranked game names no rift: it gets whatever a Ranked run gets
  const run = releaseAncients(createRun(seed, heroId, mode, undefined, pinnedSet, picked.length > 0 ? picked : undefined, createOpts), runOpts?.ancients);
  if (trial) { run.queue = 'unranked'; run.trialId = trial.id; }
  // The run pins its set at creation; the lobby seats from the SAME set, so a set-2 run never faces a seat
  // driven by a set-1 recording (whose bodies are cards this run cannot otherwise see).
  // BOTS opponents: seat seven authored, scaling omen boards instead of recorded player runs.
  // OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): a ranked lobby whose table was picked at Play sits the player in it.
  const atTable = mode === 'lobby' && !trial && seatOpts?.table ? seatPlayerAtTable(seatOpts.table, heroId, seed, run.setId) : null;
  const lobby = atTable ?? (practiceConfig?.opponents === 'bots'
    ? createPracticeBotLobby(seed, heroId, practiceConfig.botDifficulty, rules)
    : createRunLobby(seed, heroId, trialRules, run.setId, devSet ? { setScopedBots: true }
      : trial ? { ...seatOpts, table: null, preferUnranked: { trialId: trial.id } } : practiceSeatOptions(mode, practiceConfig, seatOpts)));
  if (trial) lobby.unrated = 'unranked';
  const me = lobby.seats[0]!;
  // The seat's pools ARE the run's health, so the HUD and every health-aware effect read one number.
  me.resolve = run.resolve;
  me.armor = run.armor;
  // The run's config carries `setId` ONLY for a dev-set game (a set other than the live one), so "this run is a dev-set
  // Practice game" is one field read (`isPracticeDevSetRun`) that a later flip of the live switch cannot change.
  if (!practiceConfig) return { ...run, lobby };
  const { setId: _chosen, ...cfgRest } = practiceConfig;
  void _chosen;
  return { ...run, lobby, practiceConfig: { ...cfgRest, tribes: picked, ...(devSet ? { setId: pinnedSet } : {}) } };
}

/**
 * What each seat took and dealt in the round that just finished.
 *
 * `lobby.round` has already advanced by the time the shop reopens, so "last round" is `round - 1`. Returned per
 * seat id so the table can print the number against the seat it happened to — a health bar that silently drops
 * tells you something changed but not how much, and how much is the whole read on whether you're winning.
 */
export function lastRoundDamage(lobby: RunLobby): Record<string, { taken: number; dealt: number }> {
  const round = lobby.round - 1;
  const out: Record<string, { taken: number; dealt: number }> = {};
  for (const e of lobby.encounters) {
    if (e.round !== round || !e.fought) continue;
    out[e.a] = { taken: e.damageToA, dealt: e.damageToB };
    out[e.b] = { taken: e.damageToB, dealt: e.damageToA };
  }
  return out;
}

/** The seat the player just fought, and how that went — for the post-combat readout. */
export function lastPlayerEncounter(lobby: RunLobby): { foe: LobbySeatState; taken: number; dealt: number } | null {
  const round = lobby.round - 1;
  const e = lobby.encounters.find((x) => x.round === round && x.fought && (x.a === 's0' || x.b === 's0'));
  if (!e) return null;
  const foeId = e.a === 's0' ? e.b : e.a;
  const foe = lobby.seats.find((x) => x.id === foeId);
  if (!foe) return null;
  const meIsA = e.a === 's0';
  return { foe, taken: meIsA ? e.damageToA : e.damageToB, dealt: meIsA ? e.damageToB : e.damageToA };
}
