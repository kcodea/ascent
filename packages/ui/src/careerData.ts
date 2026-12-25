import type { Tribe } from '@game/core';
import { SETS, type SetId } from '@game/content';
import { RANK_RULES, parseBoardStrength, parseLobbyStrength, parseMatchDetails, type BoardSnapshot, type LobbyStrength, type MatchDetails, type ReplayV2 } from '@game/sim';
import { lengthText, matchLength, matchLengthMs, type MatchLength } from './activePlayClock';
import { careerGameRankOf } from './gameRankData';

/**
 * CAREER PAGE DATA (owner rebuild 2026-09-19) — the pure half of the Career page: the run row model the page
 * renders, how a row is assembled from the server tables, and every number the three columns print.
 *
 * WHERE THE NUMBERS COME FROM (the contract the page + tests pin):
 *  - `run_history` is the per-account run log (one row per finished lobby run, the whole `RunHistoryEntry`
 *    in its `entry` jsonb). It carries hero, round reached, the W–L–D record, placement, the FINAL BOARD,
 *    Gold spent, actions-per-round, the rating delta, the run's seed and its end time. (The `runs` table is
 *    the Hall of Champions — 1st-place finishes only — so it cannot be the match history.)
 *  - `run_telemetry` carries the v2 replay. A LIGHT probe (JSON-path scalars, never the payload) tells us per
 *    run whether a watchable replay exists (→ WATCH REPLAY) and the recording's first/last frame clock (→ run
 *    length). The two tables share no id; the run's SEED is the join (the same key `fetchReplayForSeed` uses).
 *  - The run's RUNES ride inside the final board snapshot (`board.runes`, stamped from the run's `ownedRunes`
 *    by `snapshotOf`) — no extra column or table; a run with no board (or none picked) shows "No runes recorded".
 *  - Anything neither table has prints "—". No server columns were added for this page.
 *
 * Everything here is pure and synchronous so it is testable without a client: the fetch lives in
 * `remoteBoards.ts` and hands its raw rows to `careerRunOf` / `joinTelemetry`.
 */

/** One run as the Career page renders it. `board` is only populated on the newest N rows (the match history);
 *  the trend / aggregate rows beyond those are fetched light (scalars only) and carry `board: null`. */
export interface CareerRun {
  /** `run_history.id` — the row key. Null only on a malformed row. */
  id: number | null;
  heroId: string;
  /** When the run ended — the entry's `at` (full datetime) when present, else the row's `created_at`. */
  at: string | null;
  /** `at` as an epoch (ms); NaN when unknown. */
  atMs: number;
  wave: number;
  wins: number;
  losses: number;
  draws: number;
  /** Lobby finish 1–8; null when the row has none (a pre-lobby run) and no telemetry row supplied one. */
  placement: number | null;
  goldSpent: number | null;
  /** Actions per round as stamped at run end (player decisions / rounds). Null on entries before it existed. */
  apt: number | null;
  ratingDelta: number | null;
  /** The player's MMR AFTER this run settled — the rank scalar (100 × division index + points), the same number
   *  the Seasonal Ranked crest prints. Stamped onto the history row server-side by `settle_rank`; null when the
   *  run was never rated (practice, no account, a pre-season row, a stamp that missed the row). A real 0 (the
   *  Bronze I floor) is a rating; only a MISSING value is null — never coerced to 0. */
  ratingAfter: number | null;
  seed: number | null;
  dominantTribe: Tribe | null;
  /** The set the run was played on (its final board's), which names its season and location (R-SEASON-06). Null = no board. */
  setId?: SetId | null;
  mode: string | null;
  /** The final warband: on the newest rows (read with the BOARD select) and on rows read in full; null on light rows
   *  AND on runs with no board. */
  board: BoardSnapshot | null;
  /** True when this row was fetched with its full entry (so a null `board` means "no board stored", not
   *  "not fetched", and a null `match` means "none recorded"). Only the game opened in Match History is read in
   *  full (Supabase cleanup P1.3); the page shows the outcome-only banner for a detailed row with no board. */
  detailed: boolean;
  /** The runes the run picked — rune ids in acquisition order (Rune of Duplication legitimately repeats one).
   *  Read off the final board snapshot's `runes` (`snapshotOf` stamps the run's `ownedRunes` there), so only a
   *  detailed row with a board can carry them; empty = "No runes recorded". */
  runes: string[];
  /** `run_telemetry.id` of a WATCHABLE v2 replay for this run — the handle `fetchReplayPayload` takes. Null =
   *  no replay (the button renders disabled). */
  replayRowId: number | null;
  /** THE match length, ms (R-MATCH-LENGTH-01): the run's recorded ACTIVE play time (`entry.activeMs`, else the
   *  telemetry replay's `activeMs`); on an older run, the recording's clock span (last frame − first frame) only
   *  up to 35 minutes (`matchLength`). Null = no number: "—", or "35+ min" when `lengthOverCap`. */
  durationMs: number | null;
  /** A legacy recording span past the 35-minute cap (owner 2026-10-09): the Length prints "35+ min". */
  lengthOverCap?: boolean;
  /** The run's recorded active play ms (`entry.activeMs`); null on entries from before 2026-10-09. */
  activeMs?: number | null;
  /** The LOBBY STRENGTH the run was played at (owner 2026-09-22): `entry.lobbyStrength`, stamped at run end
   *  (or back-filled by `settle_rank`). Null on rows without a stamp — the row then prints nothing for it. */
  lobbyStrength: LobbyStrength | null;
  /** BOARD STRENGTH (R-LOBBY-09): `entry.boardStrength`, the run's strength percentile frozen when it ended. Null =
   *  not scored (older runs, a score not ready in time); the row prints nothing. */
  boardStrength?: number | null;
  /** MATCH DETAILS (2026-09-28): the lobby at the moment this run ended (`entry.match`), only on detailed rows.
   *  Null on light rows and on every run recorded before it existed ("Details weren't recorded for this match"). */
  match?: MatchDetails | null;
  /** THE RANK THE GAME WAS PLAYED AT (R-GAME-RANK-01): the division `settle_rank` settled it from
   *  (`entry.rank.before.divisionIndex`, 0 = Bronze I ... 23 = Ascendant IV). Null on an unranked run and on a row the
   *  server's stamp never reached: the page then shows no rank. */
  rank?: number | null;
}

/** The subset of a `run_history` row the page reads — either the full `entry` (detailed) or the JSON-path
 *  scalars the light select projects out of it. Every field optional: rows predate most of them. */
export interface RunHistoryRowLike {
  id?: unknown;
  created_at?: unknown;
  hero_id?: unknown;
  wave?: unknown;
  wins?: unknown;
  placement?: unknown;
  mode?: unknown;
  /** The full entry (detailed select). */
  entry?: unknown;
  /** Light-select aliases (`x:entry->>x`) — PostgREST returns `->>` scalars as TEXT, so these are parsed. */
  losses?: unknown; draws?: unknown; apt?: unknown; seed?: unknown; gold_spent?: unknown;
  rating_delta?: unknown; rating_after?: unknown; at?: unknown; dominant_tribe?: unknown;
  /** `lobby_strength:entry->lobbyStrength` (`->`, so the JSON object itself). */
  lobby_strength?: unknown;
  /** `board_strength:entry->>boardStrength` (text). */
  board_strength?: unknown;
  /** `active_ms:entry->>activeMs` (text) — the run's active play ms (R-MATCH-LENGTH-01). */
  active_ms?: unknown;
  /** `set_id:entry->board->>setId` (text). Null = the game never recorded it. */
  set_id?: unknown;
  /** `rank_before:entry->rank->before` (`->`, the JSON object) — the position the game settled from (R-GAME-RANK-01). */
  rank_before?: unknown;
  /** `board:entry->board` (the BOARD select, Supabase cleanup P1.3): the final board without the rest of the entry.
   *  Gives the banner, the list portrait skins and the MMR tip their board; the match details wait for the full row. */
  board?: unknown;
}

/** One `run_telemetry` row as the LIGHT probe projects it — scalars only, never the replay payload. */
export interface TelemetryProbeRow {
  id?: unknown;
  /** `replay->>seed` (text). */
  seed?: unknown;
  /** `replay->v2->>version` ('2' on a watchable row). */
  v2_version?: unknown;
  /** `replay->v2->frames->0->>tMs` / `replay->v2->frames->-1->>tMs` (text numbers). */
  first_t?: unknown;
  last_t?: unknown;
  /** `replay->v2->>activeMs` (text) — the recorded active play ms (R-MATCH-LENGTH-01); absent on older rows. */
  active_ms?: unknown;
  placement?: unknown;
  created_at?: unknown;
  /** The set the game was played on: what a history row from before 2026-12-24 is missing. */
  set_id?: unknown;
}

const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '') { const n = Number(v); return Number.isFinite(n) ? n : null; }
  return null;
};
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

const TRIBES: readonly Tribe[] = ['beast', 'dragon', 'mech', 'undead', 'demon', 'neutral', 'kobold', 'dwarf', 'celestial', 'spirit'];
const tribeOf = (v: unknown): Tribe | null => (typeof v === 'string' && (TRIBES as readonly string[]).includes(v) ? (v as Tribe) : null);

/** A stored set id, or null for one this build does not know. */
export const rowSetId = (v: unknown): SetId | null => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(SETS, v) ? (v as SetId) : null);

/** Human tribe names for the Favorite Tribe tile. */
export const TRIBE_LABEL: Record<Tribe, string> = {
  beast: 'Beast', dragon: 'Dragon', mech: 'Mech', undead: 'Undead', demon: 'Demon', neutral: 'Neutral', kobold: 'Kobold', dwarf: 'Dwarf',
  celestial: 'Celestial', spirit: 'Spirit',
};

/**
 * Shape one `run_history` row into a `CareerRun`. Reads the full `entry` when the row carries one (the
 * detailed select) and the light aliases otherwise; the scalar columns (`hero_id`, `wave`, `wins`,
 * `placement`) are the fallback for both. Never throws on a malformed row — fields it can't read are null.
 */
export function careerRunOf(row: RunHistoryRowLike): CareerRun {
  const e = (row.entry && typeof row.entry === 'object' ? row.entry : {}) as Record<string, unknown>;
  const detailed = !!row.entry && typeof row.entry === 'object';
  const at = str(e.at) ?? (str(e.date) ? `${str(e.date)}T00:00:00` : null) ?? str(row.at) ?? str(row.created_at);
  const atMs = at ? Date.parse(at) : NaN;
  const rawBoard = detailed ? e.board : row.board;
  const board = rawBoard && typeof rawBoard === 'object' && Array.isArray((rawBoard as BoardSnapshot).minions)
    ? (rawBoard as BoardSnapshot) : null;
  const runes = board && Array.isArray(board.runes) ? (board.runes as unknown[]).filter((id): id is string => typeof id === 'string' && id !== '') : [];
  const activeMs = nonNegative(num(e.activeMs) ?? num(row.active_ms));
  return {
    id: num(row.id),
    heroId: str(e.heroId) ?? str(row.hero_id) ?? '',
    at, atMs,
    wave: num(e.wave) ?? num(row.wave) ?? 0,
    wins: num(e.wins) ?? num(row.wins) ?? 0,
    losses: num(e.losses) ?? num(row.losses) ?? 0,
    draws: num(e.draws) ?? num(row.draws) ?? 0,
    placement: positive(num(row.placement) ?? num(e.placement)),
    goldSpent: num(e.goldSpent) ?? num(row.gold_spent),
    apt: num(e.apt) ?? num(row.apt),
    ratingDelta: num(e.ratingDelta) ?? num(row.rating_delta),
    // The server's settle stamp (`->>` hands it back as text on a light row): "0" reads as a real 0; a row the
    // stamp never reached has no key at all → null, never 0.
    ratingAfter: num(e.ratingAfter) ?? num(row.rating_after),
    seed: num(e.seed) ?? num(row.seed),
    dominantTribe: tribeOf(e.dominantTribe) ?? tribeOf(row.dominant_tribe),
    // Absent = unknown, never a guess: such a game counts only under Lifetime (R-SEASON-06).
    setId: rowSetId(board?.setId) ?? rowSetId(row.set_id),
    mode: str(e.mode) ?? str(row.mode),
    board,
    detailed,
    runes,
    replayRowId: null,
    // The entry's own active time is THE length; a run without one waits for the telemetry join (legacy span).
    durationMs: activeMs,
    activeMs,
    lobbyStrength: parseLobbyStrength(e.lobbyStrength) ?? parseLobbyStrength(row.lobby_strength),
    boardStrength: parseBoardStrength(e.boardStrength) ?? parseBoardStrength(row.board_strength),
    match: parseMatchDetails(e.match),
    rank: careerGameRankOf((e.rank as { before?: unknown } | undefined)?.before ?? row.rank_before, str(e.mode) ?? str(row.mode)),
  };
}

const positive = (n: number | null): number | null => (n !== null && n > 0 ? n : null);
/** A `MatchLength` as the row fields every Length surface reads. */
export const lengthFieldsOf = (l: MatchLength): { durationMs: number | null; lengthOverCap: boolean } => ({ durationMs: l.ms, lengthOverCap: l.overCap });
const nonNegative = (n: number | null): number | null => (n !== null && n >= 0 ? n : null);

/** A telemetry probe row → the per-run facts the page wants from it. `hasReplay` needs BOTH a v2 version
 *  stamp and a numeric row id (the fetch handle). `durationMs` is the RAW frame span (needs both clocks) and
 *  `activeMs` the recorded active play time; `joinTelemetry` picks the length from them (`matchLengthMs`). */
export function telemetryFactsOf(r: TelemetryProbeRow): { rowId: number | null; seed: number | null; hasReplay: boolean; durationMs: number | null; activeMs: number | null; placement: number | null; setId: SetId | null } {
  const rowId = num(r.id);
  const v2 = r.v2_version === 2 || r.v2_version === '2';
  const first = num(r.first_t);
  const last = num(r.last_t);
  const durationMs = first !== null && last !== null && last >= first ? last - first : null;
  return { rowId, seed: num(r.seed), hasReplay: v2 && rowId !== null, durationMs, activeMs: nonNegative(num(r.active_ms)), placement: positive(num(r.placement)), setId: rowSetId(r.set_id) };
}

/**
 * Join the telemetry probe onto the history rows BY SEED (newest probe row wins on a duplicate seed). A run
 * with no telemetry row keeps `replayRowId`/`durationMs` null; a run with no placement of its own adopts the
 * telemetry row's. Pure — the fetch calls this after both queries land.
 */
export function joinTelemetry(runs: CareerRun[], probe: TelemetryProbeRow[]): CareerRun[] {
  const bySeed = new Map<number, ReturnType<typeof telemetryFactsOf>>();
  for (const r of probe) {
    const f = telemetryFactsOf(r);
    if (f.seed === null || bySeed.has(f.seed)) continue; // newest first → first sighting wins
    bySeed.set(f.seed, f);
  }
  return runs.map((run) => {
    const f = run.seed !== null ? bySeed.get(run.seed) : undefined;
    if (!f) return run;
    return {
      ...run,
      replayRowId: f.hasReplay ? f.rowId : null,
      // R-MATCH-LENGTH-01: active time first (the entry's, then the replay's); a legacy span up to 35 min, else "35+".
      ...lengthFieldsOf(matchLength({ activeMs: run.activeMs ?? f.activeMs, spanMs: f.durationMs })),
      placement: run.placement ?? f.placement,
      setId: run.setId ?? f.setId,
    };
  });
}

// ── Per-run derivations ─────────────────────────────────────────────────────────────────────────────────

/** Player decisions this run ≈ actions-per-round × rounds (APT was stamped as decisions ÷ rounds to 0.1, so
 *  the product is within a decision of the true count). Null when the entry predates APT. */
export function actionsOf(run: Pick<CareerRun, 'apt' | 'wave'>): number | null {
  if (run.apt === null || run.wave <= 0) return null;
  return Math.round(run.apt * run.wave);
}

/** Actions per minute over the recording's clock — null without a length or an action count. */
export function apmOf(run: Pick<CareerRun, 'apt' | 'wave' | 'durationMs'>): number | null {
  const actions = actionsOf(run);
  if (actions === null || run.durationMs === null || run.durationMs <= 0) return null;
  return Math.round((actions / (run.durationMs / 60_000)) * 10) / 10;
}

/** "36 min" for the outcome block; "<1 min" under a minute; "—" when unknown. */
export function runLengthText(durationMs: number | null, overCap = false): string {
  return lengthText(durationMs, overCap);
}

/** 1st / 2nd / 3rd / 4th … (11th–13th handled). Duplicated from runHistory.ts on purpose: this module must
 *  stay free of the local-storage history layer. */
export function ordinalOf(n: number): string {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

/** The outcome block's headline: 1st reads VICTORY (green); any other placement reads as its ordinal
 *  ("4TH"), top-4 in the neutral cream, 5th–8th in red; no placement at all reads "—". */
export function outcomeOf(placement: number | null): { label: string; cls: 'won' | 'top4' | 'lost' | 'none' } {
  if (placement === null) return { label: '—', cls: 'none' };
  if (placement === 1) return { label: 'VICTORY', cls: 'won' };
  return { label: ordinalOf(placement).toUpperCase(), cls: placement <= 4 ? 'top4' : 'lost' };
}

// ── The MATCH win (owner ruling 2026-09-20) ─────────────────────────────────────────────────────────────
//
// A match is WON by PLACEMENT — top 4 = W, 5th–8th = L. Fights (the per-round combat W–L the entry also
// carries) are no longer the unit anywhere on the Career page: the banner's record, the Heroes tab's record +
// win rate and the Win Rate trend all use this definition. A run with no placement is neither.

/** Top 4 = a match win; 5th–8th = a loss; no placement = null (unknown, counted in neither column). */
export function isMatchWin(placement: number | null): boolean | null {
  if (placement === null) return null;
  return placement <= 4;
}

/** The banner's placement outcome under the hero name: WIN (green) / LOSS (red) / "—". */
export function matchResultOf(placement: number | null): { label: string; cls: 'win' | 'loss' | 'none' } {
  const w = isMatchWin(placement);
  if (w === null) return { label: '—', cls: 'none' };
  return w ? { label: 'WIN', cls: 'win' } : { label: 'LOSS', cls: 'loss' };
}

/** "Sep 19, 2026" for the outcome block; '' when the time is unknown. */
export function playedOnText(atMs: number): string {
  if (!Number.isFinite(atMs)) return '';
  return new Date(atMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// ── Replay-derived facts (a full v2 payload in hand) ────────────────────────────────────────────────────

/** What a full v2 replay says about its run — the same facts the light probe reads off the server, plus the
 *  ones only the frames carry (the true action count, Gold spent). Used when a payload IS in hand (the
 *  store's "Rewatch last game" replay, tests) and as the reference the probe's derivations are checked against. */
export function replaySummary(replay: ReplayV2): {
  placement: number | null;
  record: { wins: number; losses: number; draws: number };
  durationMs: number | null;
  actions: number;
  goldSpent: number | null;
  apm: number | null;
} {
  const frames = replay.frames;
  const first = frames[0];
  const last = frames[frames.length - 1];
  const spanMs = first && last && last.tMs >= first.tMs ? last.tMs - first.tMs : null;
  // R-MATCH-LENGTH-01: the recorded active play time; an older replay's span only up to the 35-minute cap.
  const durationMs = matchLengthMs({ activeMs: replay.activeMs, spanMs });
  let actions = 0;
  let goldSpent: number | null = null;
  for (const f of frames) {
    if (f.kind === 'shop') {
      if (f.cause !== 'turnStart') actions++;
      const g = (f.view as { goldSpent?: unknown }).goldSpent;
      if (typeof g === 'number') goldSpent = g;
    } else if (f.kind === 'shopDelta') {
      if (f.cause !== 'turnStart') actions++;
      const g = (f.changed as { goldSpent?: unknown }).goldSpent;
      if (typeof g === 'number') goldSpent = g;
    }
  }
  const placement = positive(replay.result?.placement ?? null);
  const record = replay.result?.record ?? { wins: 0, losses: 0, draws: 0 };
  const apm = durationMs !== null && durationMs > 0 ? Math.round((actions / (durationMs / 60_000)) * 10) / 10 : null;
  return { placement, record, durationMs, actions, goldSpent, apm };
}

// ── Left column aggregates ──────────────────────────────────────────────────────────────────────────────

export interface CareerAggregates {
  runs: number;
  /** Most-played hero (ties → the one played most recently). Null with no runs. */
  mostPlayedHero: string | null;
  /** Placement-1 finishes. */
  firsts: number;
  /** Top-4 finishes as a whole percent of the runs that recorded a placement; null when none did. */
  top4Pct: number | null;
  /** Bottom-4 finishes (5th–8th) — the MATCH losses (`isMatchWin`), as a count. A run with no placement
   *  (course / rift runs) counts in neither this nor `top4Pct` (owner ask 2026-09-21). */
  losses: number;
  /** Mean placement to one decimal over the runs that recorded one; null when none did. */
  avgPlacement: number | null;
  /** The final board's dominant tribe seen most often across runs; null when no run recorded one. */
  favoriteTribe: Tribe | null;
}

/** The five left-column tiles + the portrait's hero, over every run handed in (newest first). Pure. */
export function careerAggregates(runs: readonly CareerRun[]): CareerAggregates {
  const heroCount = new Map<string, number>();
  const tribeCount = new Map<Tribe, number>();
  let placed = 0, firsts = 0, top4 = 0, losses = 0, placementSum = 0;
  for (const r of runs) {
    if (r.heroId) heroCount.set(r.heroId, (heroCount.get(r.heroId) ?? 0) + 1);
    if (r.dominantTribe) tribeCount.set(r.dominantTribe, (tribeCount.get(r.dominantTribe) ?? 0) + 1);
    if (r.placement !== null) {
      placed++;
      placementSum += r.placement;
      if (r.placement === 1) firsts++;
      if (r.placement <= 4) top4++;
      else losses++;
    }
  }
  // Map insertion order is newest-first, so on a tie the FIRST max is the most recently played.
  let mostPlayedHero: string | null = null, best = 0;
  for (const [h, c] of heroCount) if (c > best) { best = c; mostPlayedHero = h; }
  let favoriteTribe: Tribe | null = null; best = 0;
  for (const [t, c] of tribeCount) if (c > best) { best = c; favoriteTribe = t; }
  return {
    runs: runs.length,
    mostPlayedHero,
    firsts,
    top4Pct: placed ? Math.round((top4 / placed) * 100) : null,
    losses,
    avgPlacement: placed ? Math.round((placementSum / placed) * 10) / 10 : null,
    favoriteTribe,
  };
}

// ── Heroes tab (owner ask 2026-09-20) ───────────────────────────────────────────────────────────────────

/** One hero's career — every run the account played it, folded. Feeds the portrait grid (and its sort). */
export interface HeroCareer {
  heroId: string;
  /** Games played on this hero (every run, placed or not). */
  runs: number;
  /** 1st-place finishes. */
  firsts: number;
  /** The MATCH record across the hero's runs — `isMatchWin`: top-4 finishes are wins, 5th–8th losses; a run
   *  with no placement counts in neither. */
  wins: number;
  losses: number;
  /** wins ÷ (wins + losses) as a whole percent; null when no run recorded a placement. */
  winRate: number | null;
  /** Mean placement to one decimal over the runs that recorded one; null when none did. */
  avgPlacement: number | null;
  /** Best (lowest) placement; null when no run recorded one. */
  bestPlacement: number | null;
  /** When the hero was last played (max run end time); NaN when no run carries a time. */
  lastAtMs: number;
  /** NET MMR (owner 2026-10-23): the sum of the rank points `settle_rank` actually APPLIED over this hero's RATED games
   *  (`ratingDeltaOf`). 0 when none is known; read it with `ratedGames`. */
  netMmr: number;
  /** How many of the hero's games carried a known applied delta (the games `netMmr` sums). 0 = no rated game: the
   *  card prints "-", never a fake 0. */
  ratedGames: number;
}

/** The MMR a run's settlement APPLIED (the starting medal's table award after the Bronze I floor on the MMR ladder;
 *  on a pre-2026-11-28 row, award + strength bonus after the retired gates: the
 *  delta the rank screen showed), or null when the run was not rated or the number is not known for sure.
 *
 *  Trusted only on a row `settle_rank` stamped: it writes `rank` (the position the game settled from, read here as
 *  `run.rank`) together with `ratingDelta = v_applied`. A row with a `ratingDelta` but no `rank` stamp is either a
 *  pre-medal-ladder run (the retired Elo delta) or a settlement that missed the row, so it is left out rather than
 *  guessed. Practice / Versus / tutorial rows never carry a rank (`careerGameRankOf`). */
export function ratingDeltaOf(r: CareerRun): number | null {
  if (r.rank == null || r.ratingDelta == null || !Number.isFinite(r.ratingDelta)) return null;
  return r.ratingDelta;
}

/** Every hero the account has played, folded over ALL the runs handed in, sorted by games played (desc), then
 *  match win rate (desc, unknown last), then hero id — heroes never played are simply absent. Pure. */
export function heroCareers(runs: readonly CareerRun[]): HeroCareer[] {
  const by = new Map<string, HeroCareer & { placementSum: number }>();
  for (const r of runs) {
    if (!r.heroId) continue;
    let h = by.get(r.heroId);
    if (!h) {
      h = { heroId: r.heroId, runs: 0, firsts: 0, wins: 0, losses: 0, winRate: null, avgPlacement: null, bestPlacement: null, lastAtMs: NaN, netMmr: 0, ratedGames: 0, placementSum: 0 };
      by.set(r.heroId, h);
    }
    h.runs++;
    const won = isMatchWin(r.placement);
    if (won !== null) {
      if (won) h.wins++; else h.losses++;
    }
    if (r.placement !== null) {
      h.placementSum += r.placement;
      if (r.placement === 1) h.firsts++;
      if (h.bestPlacement === null || r.placement < h.bestPlacement) h.bestPlacement = r.placement;
    }
    if (Number.isFinite(r.atMs) && !(h.lastAtMs >= r.atMs)) h.lastAtMs = r.atMs;
    const d = ratingDeltaOf(r);
    if (d !== null) { h.netMmr += d; h.ratedGames++; }
  }
  const out: HeroCareer[] = [...by.values()].map(({ placementSum, ...h }) => {
    const placed = h.wins + h.losses;
    return {
      ...h,
      winRate: placed > 0 ? Math.round((h.wins / placed) * 100) : null,
      avgPlacement: placed ? Math.round((placementSum / placed) * 10) / 10 : null,
    };
  });
  return sortHeroCareers(out, 'games');
}

/** How the Heroes grid is ordered (owner 2026-10-23): games played (most first), average placement (best = lowest
 *  first) or Net MMR (highest first). */
export type HeroSort = 'games' | 'avg' | 'mmr';
export const HERO_SORTS: readonly HeroSort[] = ['games', 'avg', 'mmr'];
export const HERO_SORT_LABEL: Record<HeroSort, string> = { games: 'Games played', avg: 'Avg placement', mmr: 'Net MMR' };

/** A sorted COPY of `heroes`. A hero with no number for the key (no placement / no rated game) sorts after every hero
 *  that has one; ties fall back to games played (desc), then match win rate (desc, unknown last), then hero id. Pure. */
export function sortHeroCareers(heroes: readonly HeroCareer[], sort: HeroSort): HeroCareer[] {
  const tie = (a: HeroCareer, b: HeroCareer): number => b.runs - a.runs || (b.winRate ?? -1) - (a.winRate ?? -1) || a.heroId.localeCompare(b.heroId);
  const key = (h: HeroCareer): number | null => (sort === 'avg' ? h.avgPlacement : sort === 'mmr' ? (h.ratedGames > 0 ? -h.netMmr : null) : null);
  if (sort === 'games') return [...heroes].sort(tie);
  return [...heroes].sort((a, b) => {
    const ka = key(a), kb = key(b);
    if (ka === null || kb === null) return ka === kb ? tie(a, b) : ka === null ? 1 : -1;
    return ka - kb || tie(a, b);
  });
}

/** Upgrade runs with rows read on demand: a FULL row (`fetchRunDetails`, the selected game) brings the final board,
 *  the runes and the match details and marks the run detailed; a BOARD row (`fetchRunBoards`, a hero filter's older
 *  games) brings the board and runes only. Only those fields are taken, so the telemetry join (Replay, length) and
 *  every scalar stay as they were. A full row wins over a board row for the same id. Runs with nothing to add come
 *  back untouched (same object). Pure. */
export function withRunDetails(runs: readonly CareerRun[], detailRows: readonly RunHistoryRowLike[]): CareerRun[] {
  const byId = new Map<number, CareerRun>();
  for (const d of detailRows) {
    if (typeof d.id !== 'number') continue;
    const up = careerRunOf(d);
    if (up.detailed || !byId.get(d.id)?.detailed) byId.set(d.id, up);
  }
  if (byId.size === 0) return [...runs];
  return runs.map((r) => {
    const up = r.id !== null && !r.detailed ? byId.get(r.id) : undefined;
    if (!up || (!up.detailed && (r.board || !up.board))) return r;
    return up.detailed
      ? { ...r, board: up.board, runes: up.runes, match: up.match ?? null, detailed: true }
      : { ...r, board: up.board, runes: up.runes };
  });
}

/** The newest `limit` runs played on `heroId` (newest first, as the page holds them). Pure; the Match History hero
 *  filter (owner 2026-10-23) reads the runs already loaded, never a new list fetch. */
export function runsOfHero(runs: readonly CareerRun[], heroId: string, limit: number): CareerRun[] {
  const out: CareerRun[] = [];
  for (const r of runs) {
    if (r.heroId !== heroId) continue;
    out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}

// ── Performance trends ──────────────────────────────────────────────────────────────────────────────────

/** The window a trend reads: the last N days, or `'all'` — no lower bound at all (owner ask 2026-09-22: "an
 *  'All time' tab so there is 7/30/90 days and all time"). `'all'` is handled by NAME, never as a large day
 *  count, so the bound is genuinely absent rather than approximately so. All time still only sees the runs the
 *  page hands in — the newest `FETCH_LIMIT` (1000) rows it fetched. */
export type TrendWindow = 7 | 30 | 90 | 'all';
export const TREND_WINDOWS: readonly TrendWindow[] = [7, 30, 90, 'all'];

/** The window's tab label: "7d" / "30d" / "90d" / "All time". */
export function trendWindowLabel(w: TrendWindow): string {
  return w === 'all' ? 'All time' : `${w}d`;
}

export interface TrendPoint {
  atMs: number;
  y: number;
  /** The MMR line's closing "now" point (owner 2026-10-03): the LIVE profile rating at `nowMs`, appended when it
   *  differs from the last stamped run. It is not a run, so the chart's run count skips it. */
  now?: true;
}
export interface TrendSeries {
  /** One point per run in the window that has the value, oldest first. The three RATE series (placement, win
   *  rate, APM) are SMOOTHED (owner 2026-09-20): a point's y is the RUNNING figure through the window up to and
   *  including that run — it starts at the first run's own value and converges on `avg`, the headline — so the
   *  line shows how the window's number moved rather than a per-run saw-tooth.
   *  The MMR series is the ONE exception and is plotted RAW — each point is the actual rating after that run.
   *  A rating is already a STATE (the ladder position the player held), not a rate to be averaged: a running
   *  mean of it would draw a number no player ever held and would smooth a season reset into a slope. Do not
   *  "fix" it back into `runningSeries`. */
  points: TrendPoint[];
  /** The headline. Rate series: the window's EXACT figure over every contributing run — the mean placement /
   *  APM to one decimal, or the overall match win rate as a whole percent. MMR: the LATEST point's rating (the
   *  player's MMR at the end of the window), a whole number — or, when the live rating is handed in, THAT
   *  number (see `trendSeries`). Always equals the last point's y when there are points. Null with no points
   *  and no live rating. */
  avg: number | null;
}
export interface TrendSet {
  /** y = the running mean lobby placement (1 best) to one decimal; `avg` = the window's mean placement. */
  placement: TrendSeries;
  /** The MATCH win rate (owner 2026-09-20): a match is won by placement (`isMatchWin` — top 4 = W, 5th–8th =
   *  L). y = the running win rate (wins so far ÷ placed runs so far, whole percent); `avg` = the window's
   *  overall share of placed runs that finished top 4. Runs with no placement contribute no point. */
  winRate: TrendSeries;
  /** y = the running mean actions-per-minute to one decimal — `apmOf` per run (needs the entry's APT AND a
   *  telemetry clock; runs without are skipped); `avg` = the window's mean APM. */
  apm: TrendSeries;
  /** y = the player's MMR AFTER each rated run (`ratingAfter` — the rank scalar the Seasonal Ranked crest
   *  prints), RAW, never a running mean (owner ask 2026-09-22: "an 'MMR' line graph that tracks mmr over
   *  time"); `avg` = the latest point's MMR. A run with no rating after settle (practice, unrated, a stamp that
   *  missed) contributes no point — never a 0; a real 0 (the Bronze I floor) does. A season reset inside the
   *  window is a real drop and is drawn as one. */
  mmr: TrendSeries;
}

/** Fold per-run values (oldest first) into the running-mean series; `avg` is the exact mean of all of them.
 *  `decimals` = 1 for placement / APM, 0 for the win rate's whole percent. */
function runningSeries(values: readonly { atMs: number; v: number }[], decimals: 0 | 1): TrendSeries {
  const k = decimals === 1 ? 10 : 1;
  let sum = 0;
  const points: TrendPoint[] = values.map(({ atMs, v }, i) => {
    sum += v;
    return { atMs, y: Math.round((sum / (i + 1)) * k) / k };
  });
  return { points, avg: points.length ? points[points.length - 1]!.y : null };
}

/** The per-run values exactly as they are (oldest first) — the MMR line; `avg` is the LAST value, the latest
 *  state. Deliberately not `runningSeries`: see `TrendSeries`. */
function rawSeries(values: readonly { atMs: number; v: number }[]): TrendSeries {
  const points: TrendPoint[] = values.map(({ atMs, v }) => ({ atMs, y: v }));
  return { points, avg: points.length ? points[points.length - 1]!.y : null };
}

/** The four trend series over the runs that ended within the window — the last `window_` days of `nowMs`, or
 *  every dated run handed in for `'all'` — oldest first: the three rates as running means, MMR raw (see
 *  `TrendSeries`). A run with no usable end time is outside every window, All time included. Pure. */
/**
 *  `liveRating` (owner 2026-10-03: "Should the MMR chart end on your live rating? yes"): the number the
 *  Seasonal Ranked crest prints — the live `profiles.rating`. The stamped `ratingAfter` rows can lag it (a
 *  settlement that wrote no career row — the old abandon settle, among others — moved the rating without a
 *  point: the chart read 250 while the crest read 210). So the MMR line ENDS on the live rating: a closing
 *  "now" point at `nowMs` is APPENDED when it differs from the last run's rating (historical points are never
 *  rewritten — they are what each run really settled at), and the headline is the live rating whenever one is
 *  given, even over an empty window. Null / non-finite → the stamped series exactly as before. */
export function trendSeries(runs: readonly CareerRun[], window_: TrendWindow, nowMs: number, liveRating: number | null = null): TrendSet {
  // All time = NO lower bound: an explicit branch, not a day count that only approximates "ever".
  const since = window_ === 'all' ? null : nowMs - window_ * 86_400_000;
  const inWindow = runs
    .filter((r) => Number.isFinite(r.atMs) && (since === null || r.atMs >= since) && r.atMs <= nowMs + 60_000)
    .slice()
    .sort((a, b) => a.atMs - b.atMs);
  const placement: { atMs: number; v: number }[] = [];
  const wins: { atMs: number; v: number }[] = [];
  const apm: { atMs: number; v: number }[] = [];
  const mmr: { atMs: number; v: number }[] = [];
  for (const r of inWindow) {
    if (r.placement !== null) placement.push({ atMs: r.atMs, v: r.placement });
    const won = isMatchWin(r.placement);
    if (won !== null) wins.push({ atMs: r.atMs, v: won ? 100 : 0 }); // the running mean of 0/100 IS the win rate %
    const a = apmOf(r);
    if (a !== null) apm.push({ atMs: r.atMs, v: a });
    // `!== null`, never truthiness: a real 0 (the Bronze I floor) is a rating and plots; only a missing one is skipped.
    if (r.ratingAfter !== null) mmr.push({ atMs: r.atMs, v: Math.round(r.ratingAfter) });
  }
  return { placement: runningSeries(placement, 1), winRate: runningSeries(wins, 0), apm: runningSeries(apm, 1), mmr: endOnLive(rawSeries(mmr), liveRating, nowMs) };
}

/** The MMR line closed on the live rating (see `trendSeries`): a "now" point when the last stamped point
 *  disagrees, and the headline always the live number. Never touches the run points themselves. */
function endOnLive(series: TrendSeries, liveRating: number | null, nowMs: number): TrendSeries {
  if (liveRating === null || !Number.isFinite(liveRating)) return series;
  const live = Math.round(liveRating);
  const last = series.points[series.points.length - 1];
  if (!last || last.y === live) return { points: series.points, avg: live };
  return { points: [...series.points, { atMs: Math.max(nowMs, last.atMs), y: live, now: true }], avg: live };
}

/** The MMR chart's axis: the window's ratings snapped OUT to the ladder's divisions (250 MMR each on the MMR ladder,
 *  2026-11-28) — from the division floor strictly below the lowest rating (clamped at 0) to the division ceiling
 *  strictly above the highest — so the box is always a whole number of divisions tall and at least one. Why not
 *  0-based like APM: a rating is a ladder POSITION, and the divisions are its natural grid — a Diamond player's
 *  4,300s would be a flat line at the top of a 0-based box, while here they read within 4250–4500. Why not bare
 *  min..max: the Bronze I floor rows (0 → 0 → 0) would degenerate and a 40 → 46 wobble would inflate to full
 *  height; snapped to divisions they sit low in a 0–250 box, as they should. A rating exactly on a division line
 *  (a fresh promotion at x / 250 = 0) never sits on a box edge. A season reset inside the window widens the box
 *  down to 0 and the line simply drops. Empty → one division, 0–250. */
export function mmrAxisOf(series: TrendSeries): { yMin: number; yMax: number } {
  const div = RANK_RULES.divisionPoints;
  if (series.points.length === 0) return { yMin: 0, yMax: div };
  let lo = Infinity, hi = -Infinity;
  for (const p of series.points) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
  const yMin = Math.max(0, Math.floor((lo - 1) / div) * div);
  const yMax = Math.max(yMin + div, Math.ceil((hi + 1) / div) * div);
  return { yMin, yMax };
}

/** Points → an SVG polyline `points` attribute inside a `w`×`h` box with `pad` px of margin. `yMin`/`yMax`
 *  fix the axis; `invert` puts yMin at the TOP (placement: 1st reads high). One point renders as a dot's
 *  worth of line (x centred). Pure; the chart component only prints the string. */
export function polylineOf(points: readonly TrendPoint[], box: { w: number; h: number; pad: number; yMin: number; yMax: number; invert?: boolean }): string {
  const { w, h, pad, yMin, yMax, invert } = box;
  const n = points.length;
  if (n === 0) return '';
  const span = Math.max(1e-9, yMax - yMin);
  const innerW = w - pad * 2, innerH = h - pad * 2;
  return points.map((p, i) => {
    const x = n === 1 ? w / 2 : pad + (i / (n - 1)) * innerW;
    const t = Math.min(1, Math.max(0, (p.y - yMin) / span));
    const y = invert ? pad + t * innerH : pad + (1 - t) * innerH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}
