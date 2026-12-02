/**
 * `npm run strength -- roundscores [--all]` (R-LOBBY-23): fight every recorded board of rounds 1 to 15 against the
 * 100 random boards of its round (the committed round sets), and write the SQL an OWNER applies. Then print what each
 * medal can seat under the round score caps. Never writes to the backend.
 *
 * Which games: the newest 500 eligible games of the set (the body the round sets are drawn from, and the window a
 * table is seated from once it is 500) plus any game the server marks live. `--all` scores every game of the set.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  MAX_SEATS_PER_PLAYER, RANK_MEDALS, ROUND_SETS_LAST_ROUND, STRENGTH_BANDS, bandVersionLabel, loadRoundSets, roundWinsOf, scoreBoard,
  type BoardSnapshot,
} from '@game/sim';
import { loadLivePool, type LiveRun } from './livePool';
import { SET } from './refBuild';
import { ROUND_SETS_WINDOW, newestRuns } from './roundSets.lib';
import { applyRoundScoresSql, medalRoundRow, roundScoreRowsOfRun, roundScoresTopUpSql, runScoresOfRows, type RoundScoreRow } from './roundScores.lib';

export const ROUND_SCORES_APPLY_OUT = 'packages/tools/.cache/round-score-bands-apply.sql';
export const ROUND_SCORES_TOPUP_OUT = 'packages/tools/.cache/round-scores-backfill.sql';
const MIGRATION = 'supabase/migrations/2026-12-11-round-score-bands.sql';

const ownerOf = (r: Pick<LiveRun, 'userId' | 'author'>): string | null =>
  (r.userId ? `id:${r.userId}` : r.author && r.author !== 'anon' ? `name:${r.author.toLowerCase()}` : null);
const minionsOf = (s: BoardSnapshot): number => s.minions?.length ?? 0;

export async function roundScores(all: boolean): Promise<void> {
  const pool = await loadLivePool();
  const ref = await loadRoundSets();
  const ofSet = pool.runs.filter((r) => r.setId === SET);
  const eligible = ofSet.filter((r) => r.eligible);
  const body = new Set(newestRuns(eligible, ROUND_SETS_WINDOW).map((r) => r.key));
  const runs = all ? ofSet : ofSet.filter((r) => r.live || body.has(r.key));
  console.log(`pool fetched ${pool.fetchedAt}: ${ofSet.length} games of ${SET}, ${eligible.length} eligible, ${ofSet.filter((r) => r.live).length} live on the server; scoring ${runs.length}${all ? ' (every game)' : ` (the newest ${ROUND_SETS_WINDOW} eligible plus the live ones)`}`);

  const rows: RoundScoreRow[] = [];
  const scored: { owner: string | null; live: boolean; inBody: boolean; mid: number | null; final: number | null }[] = [];
  let fights = 0;
  const t0 = performance.now();
  for (const run of runs) {
    const first = new Map<number, BoardSnapshot>();
    for (const b of run.boards) if (!first.has(b.wave)) first.set(b.wave, b.snapshot);
    const shape = run.boards.map((b) => ({ rowId: b.rowId, wave: b.wave, minions: minionsOf(b.snapshot) }));
    const own = roundScoreRowsOfRun(shape, ROUND_SETS_LAST_ROUND, (round) => {
      const s = scoreBoard({ ...first.get(round)!, wave: round, setId: SET }, ref);
      if (s) fights += s.fights;
      return roundWinsOf(s, round, ref.version);
    });
    rows.push(...own);
    if (run.eligible) scored.push({ owner: ownerOf(run), live: run.live, inBody: body.has(run.key), ...runScoresOfRows(shape, own) });
  }
  console.log(`scored ${runs.length} games, ${rows.filter((r) => r.wins !== null).length} boards, ${fights} fights in ${Math.round((performance.now() - t0) / 1000)} s`);

  mkdirSync(dirname(ROUND_SCORES_APPLY_OUT), { recursive: true });
  writeFileSync(ROUND_SCORES_APPLY_OUT, applyRoundScoresSql(readFileSync(MIGRATION, 'utf8'), ref.version, rows));
  writeFileSync(ROUND_SCORES_TOPUP_OUT, roundScoresTopUpSql(ref.version, rows));
  console.log(`wrote ${ROUND_SCORES_APPLY_OUT}: the round score migration with this backfill inside its transaction. FIRST APPLY: an OWNER runs this one file, before Ship Ascent.`);
  console.log(`wrote ${ROUND_SCORES_TOPUP_OUT}: the backfill alone, for a later top-up or re-score.`);

  // What each medal can seat, in the window as the server has it now and in the 500-game body.
  for (const [label, games] of [['the server\'s live window', scored.filter((r) => r.live)], [`the newest ${ROUND_SETS_WINDOW} eligible games`, scored.filter((r) => r.inBody)]] as const) {
    const unscored = games.filter((r) => r.final === null).length;
    const noMid = games.filter((r) => r.final !== null && r.mid === null).length;
    console.log(`\n${label}: ${games.length} games; ${unscored} without round scores, ${noMid} with a Final Board Strength and no Mid Game Strength`);
    console.log('  medal      band                              games  players  seats at 2 per player');
    for (const medal of RANK_MEDALS) {
      const band = STRENGTH_BANDS[medal];
      const m = medalRoundRow(games, band, MAX_SEATS_PER_PLAYER);
      console.log(`  ${medal.padEnd(10)} ${bandVersionLabel(band).padEnd(33)} ${String(m.games).padStart(5)}  ${String(m.players).padStart(7)}  ${String(m.seats).padStart(5)}${m.seats < 7 ? '   <-- cannot fill a table of 7' : ''}`);
    }
  }
}
