/**
 * The ROUND SCORE backfill as pure functions (R-LOBBY-23, owner 2026-12-01: "we will use these two scores to redo
 * matchmaking ranks bronze through ascendant"). Every recorded board of rounds 1 to 15 gets its round score (the
 * fights it won or tied out of 100 against the 100 random boards of its round); the database derives each recorded
 * game's Mid Game and Final Board Strength from them (`pool_round_scores()`,
 * supabase/migrations/2026-12-11-round-score-bands.sql). The CLI writes the text to a file an owner runs; nothing
 * here touches the backend.
 */
import { runInStrengthBand, runRoundScoresOf, type RunRoundBoard, type StrengthBand } from '@game/sim';

export interface RoundScoreRow {
  /** `boards.id`. */
  rowId: string;
  /** Fights won or tied out of 100; null for a board that has none (empty, or on a round past the last set). */
  wins: number | null;
}

/**
 * One run's rows. `score(round)` fights the FIRST board recorded on `round` against that round's set (null when it
 * cannot be scored). Every row of a round gets that round's score, so whichever row the database takes has it. An
 * empty board, and a board on a round past `lastRound`, gets null (the database reads an empty board as 0).
 */
export function roundScoreRowsOfRun(
  boards: readonly { rowId: string; wave: number; minions: number }[], lastRound: number,
  score: (round: number) => number | null,
): RoundScoreRow[] {
  const first = new Map<number, { minions: number }>();
  for (const b of boards) if (!first.has(b.wave)) first.set(b.wave, b);
  const wins = new Map<number, number | null>();
  for (const [round, b] of first) wins.set(round, round >= 1 && round <= lastRound && b.minions > 0 ? score(round) : null);
  return boards.map((b) => ({ rowId: b.rowId, wins: wins.get(b.wave) ?? null }));
}

/** A run's two scores from its rows, exactly as the database will derive them (`runRoundScoresOf`). */
export function runScoresOfRows(boards: readonly { rowId: string; wave: number; minions: number }[], rows: readonly RoundScoreRow[]): { mid: number | null; final: number | null } {
  const byId = new Map(rows.map((r) => [r.rowId, r.wins]));
  return runRoundScoresOf(boards.map((b): RunRoundBoard => ({ round: b.wave, minions: b.minions, wins: byId.get(b.rowId) ?? null })));
}

/** What the database holds for one board row's round score (`boards.round_wins` / `round_ref`). */
export interface StoredRoundScore { wins: number | null; ref: string | null }

/** Does the database already hold exactly this fresh round score? A score must carry the current round sets version:
 *  the same count under other sets is a different score. An unscored board matches only an unscored row. */
export function storedRoundMatches(fresh: RoundScoreRow, stored: StoredRoundScore | undefined, version: string): boolean {
  if (!stored) return false;
  if (fresh.wins === null) return stored.wins === null && stored.ref === null;
  return stored.wins === fresh.wins && stored.ref === version;
}

/** The fresh round rows the database does not hold yet (R-STRENGTH-RESCORE-01; a row with no stored score is changed). */
export function roundRowsThatChanged(rows: readonly RoundScoreRow[], stored: ReadonlyMap<string, StoredRoundScore>, version: string): RoundScoreRow[] {
  return rows.filter((r) => !storedRoundMatches(r, stored.get(r.rowId), version));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The UPDATE alone (no transaction lines): each value is (boards.id, fights won or tied). It REPLACES every listed
 *  board's round score. */
export function roundScoresUpdateSql(version: string, rows: readonly RoundScoreRow[]): string {
  if (!/^[a-z0-9-]+$/.test(version)) throw new Error(`unexpected round sets version: ${version}`);
  if (!rows.length) return '-- (no boards to score)';
  const value = (r: RoundScoreRow): string => {
    if (!UUID.test(r.rowId)) throw new Error(`not a uuid: ${r.rowId}`);
    if (r.wins !== null && !(Number.isInteger(r.wins) && r.wins >= 0 && r.wins <= 100)) throw new Error(`not a round score: ${r.wins}`);
    return `  ('${r.rowId}'::uuid, ${r.wins === null ? 'null::int' : String(r.wins)})`;
  };
  return [
    `update public.boards b set round_wins = v.wins::smallint, round_ref = case when v.wins is null then null else '${version}' end`,
    'from (values',
    rows.map(value).join(',\n'),
    ') as v(id, wins)',
    'where b.id = v.id;',
  ].join('\n');
}

/** The marker in the migration the backfill goes in front of: step 7 rates the games, so the scores must be there. */
export const ROUND_MIGRATION_START_MARKER = '-- ── 7. Start';

/**
 * THE FILE AN OWNER APPLIES: the round score migration with the backfill UPDATE written INSIDE its transaction, just
 * before the step that rates the games. Applied alone, the migration stores no scores and every recorded game keeps
 * the earlier limits; one transaction means the medals switch in one step.
 */
export function applyRoundScoresSql(migration: string, version: string, rows: readonly RoundScoreRow[]): string {
  const at = migration.indexOf(ROUND_MIGRATION_START_MARKER);
  if (at < 0 || migration.indexOf(ROUND_MIGRATION_START_MARKER, at + 1) >= 0) throw new Error('the migration has no single "7. Start" step to put the backfill before');
  if (migration.slice(0, at).split(/^begin;$/m).length !== 2 || migration.slice(at).split(/^commit;$/m).length !== 2) throw new Error('the migration is not one begin ... commit around step 7');
  return `${migration.slice(0, at)}-- ── 6b. BACKFILL (generated by \`npm run strength -- roundscores\`): every scored board's ${version} round score ──\n${roundScoresUpdateSql(version, rows)}\n\n${migration.slice(at)}`;
}

/** The backfill alone, for a database that already has the migration (a later top-up, or a re-score after a balance
 *  change or new round sets): one transaction that writes the scores and rates the games again. */
export function roundScoresTopUpSql(version: string, rows: readonly RoundScoreRow[]): string {
  return [
    '-- ROUND SCORE BACKFILL (R-LOBBY-23). Generated by `npm run strength -- roundscores`; do not edit.',
    `-- Round sets ${version}. A TOP-UP, for a database that already has supabase/migrations/2026-12-11-round-score-bands.sql`,
    '-- (the first apply is round-score-bands-apply.sql). It REPLACES every listed score, then rates the games again.',
    'begin;',
    "select pg_advisory_xact_lock(hashtext('public.pool_refresh_dirty'));",
    roundScoresUpdateSql(version, rows),
    'select public.pool_strength_refresh(null, null, null);',
    'commit;',
    '',
  ].join('\n');
}

/** For one medal's band: the scored games it can seat, the players who made them, and the seats those games can fill
 *  under a per-player cap of `cap`. A game with no Final Board Strength is not counted (the earlier limits judge it). */
export function medalRoundRow(
  runs: readonly { owner: string | null; mid: number | null; final: number | null }[], band: StrengthBand | null, cap: number,
): { games: number; seats: number; players: number } {
  const inBand = runs.filter((r) => r.final !== null && runInStrengthBand({ mid: r.mid, final: r.final }, band));
  const per = new Map<string, number>();
  let loose = 0;
  for (const r of inBand) { if (!r.owner) loose++; else per.set(r.owner, (per.get(r.owner) ?? 0) + 1); }
  let seats = loose;
  for (const c of per.values()) seats += Math.min(cap, c);
  return { games: inBand.length, seats, players: per.size + loose };
}
