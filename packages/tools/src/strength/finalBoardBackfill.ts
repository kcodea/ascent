/**
 * One-off (2026-12-03): FINAL BOARD STRENGTH for ranked games recorded before v0.2.23, when the client did not score it
 * yet (R-RESULTS-STRENGTH-FINAL-01). For every seat of every `run_history` match record that has no `finalStrength`,
 * read the board that seat fielded from `boards` (by its `runKey`), score it exactly as the client's `queueFinalBoards`
 * does (the committed round sets, `finalBoardRoundOf` of the round shown, a recording that ended earlier carried into
 * that round, an empty board 0), and write the UPDATE SQL. Reads only; an owner applies the file with db:apply.
 *
 *   npx tsx packages/tools/src/strength/finalBoardBackfill.ts validate   score games that already HAVE it and compare
 *   npx tsx packages/tools/src/strength/finalBoardBackfill.ts backfill   write supabase/backfill/<date>-final-board-strength.sql
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { finalBoardRoundOf, loadRoundSets, roundWinsOf, scoreBoard, winsOfRaw, type BoardSnapshot } from '@game/sim';
import { runSql } from '../../../../scripts/supabase/lib.mjs';

const OUT = 'supabase/backfill/2026-12-03-final-board-strength.sql';
const CHUNK = 40;

interface SeatRow { gid: number; sid: string; fr: number; w: number | null; stored: number | null; storedRound: number | null; snap: BoardSnapshot | null }

const hasFinal = `exists (select 1 from jsonb_array_elements(h.entry->'match'->'seats') x where x ? 'finalStrength')`;

function gameIds(validate: boolean): number[] {
  const rows = runSql(`select id from run_history h where h.entry->'match'->'seats' is not null and ${validate ? '' : 'not '}${hasFinal} order by id;`) as unknown as { id: number }[];
  return rows.map((r) => Number(r.id));
}

function seatsOf(ids: number[]): SeatRow[] {
  const sql = `
with s as (
  select h.id gid, s->>'id' sid, coalesce((s->>'self')::boolean, false) self, s->>'runKey' rk,
         least(greatest((s->'board'->>'round')::int, 1), 15) fr,
         (s->>'finalStrength')::int stored, (s->>'finalRound')::int stored_round
  from run_history h, jsonb_array_elements(h.entry->'match'->'seats') s
  where h.id in (${ids.join(',')}) and s->>'runKey' is not null and jsonb_typeof(s->'board') = 'object'),
k as (select s.*, split_part(rk, '|', 1) a, split_part(rk, '|', 2) hh, nullif(split_part(rk, '|', 3), '')::bigint sd from s)
select jsonb_agg(jsonb_build_object('gid', k.gid, 'sid', k.sid, 'fr', k.fr, 'stored', k.stored, 'storedRound', k.stored_round,
  'w', b.wave, 'snap', b.snapshot)) v
from k left join lateral (
  select b.wave, b.snapshot from boards b
  where b.author = k.a and b.hero_id = k.hh and b.seed = k.sd and coalesce(b.origin, 'self') <> 'synthetic'
    and (case when k.self then b.wave = k.fr else b.wave <= k.fr end)
  order by b.wave desc, b.id asc limit 1) b on true;`;
  const v = (runSql(sql) as unknown as { v: unknown }[])[0]?.v;
  const rows = (typeof v === 'string' ? JSON.parse(v) : v) as SeatRow[] | null;
  return rows ?? [];
}

async function main(): Promise<void> {
  const mode = process.argv[2];
  if (mode !== 'validate' && mode !== 'backfill') throw new Error('usage: finalBoardBackfill.ts <validate|backfill>');
  const validate = mode === 'validate';
  const ref = await loadRoundSets();
  const ids = gameIds(validate);
  console.log(`${ids.length} games ${validate ? 'WITH' : 'without'} Final Board Strength; round sets ${ref.version}`);

  const result = new Map<number, Record<string, [number, number]>>();
  let seats = 0, scored = 0, noBoard = 0, unscorable = 0, same = 0, diff = 0;
  const diffs: string[] = [];
  const t0 = performance.now();
  for (let i = 0; i < ids.length; i += CHUNK) {
    for (const r of seatsOf(ids.slice(i, i + CHUNK))) {
      seats++;
      if (!r.snap || r.w === null || !Array.isArray(r.snap.minions)) { noBoard++; continue; }
      const board: BoardSnapshot = { ...r.snap, wave: r.w };
      let wins: number | null;
      if (!board.minions.length) wins = 0;
      else if (r.w === r.fr) wins = roundWinsOf(scoreBoard(board, ref), r.fr, ref.version);
      else { const s = scoreBoard(board, ref, r.fr); wins = s ? winsOfRaw(s.raw) : null; }
      if (wins === null) { unscorable++; continue; }
      scored++;
      if (validate) {
        if (r.stored === null) continue;
        if (r.stored === wins && r.storedRound === r.fr) same++;
        else { diff++; if (diffs.length < 25) diffs.push(`game ${r.gid} ${r.sid}: stored ${r.stored}@${r.storedRound}, computed ${wins}@${r.fr} (board wave ${r.w})`); }
      } else {
        const g = result.get(r.gid) ?? {};
        g[r.sid] = [wins, finalBoardRoundOf(r.fr)];
        result.set(r.gid, g);
      }
    }
    process.stdout.write(`\r${Math.min(i + CHUNK, ids.length)}/${ids.length} games, ${scored} seats scored, ${Math.round((performance.now() - t0) / 1000)} s`);
  }
  console.log(`\nseats ${seats}: scored ${scored}, no recorded board ${noBoard}, not scorable (other set / no score) ${unscorable}`);
  if (validate) {
    console.log(`against the stored scores: ${same} equal, ${diff} different`);
    for (const d of diffs) console.log('  ' + d);
    return;
  }

  // One UPDATE per game: add finalStrength/finalRound to the seats scored here, and only to a seat that has none, so a
  // re-run (or a record the client already scored) is never overwritten.
  const lines: string[] = [
    '-- Final Board Strength backfill for ranked match records saved before v0.2.23 (2026-12-03).',
    '-- Generated by packages/tools/src/strength/finalBoardBackfill.ts; scored with round sets ' + ref.version + '.',
    'begin;',
  ];
  for (const [gid, map] of [...result.entries()].sort((a, b) => a[0] - b[0])) {
    const json = JSON.stringify(map).replace(/'/g, "''");
    lines.push(
      `update run_history h set entry = jsonb_set(h.entry, '{match,seats}', (select jsonb_agg(case when v.m ? (s->>'id') and not (s ? 'finalStrength') ` +
      `then s || jsonb_build_object('finalStrength', (v.m->(s->>'id')->>0)::int, 'finalRound', (v.m->(s->>'id')->>1)::int) else s end order by o) ` +
      `from jsonb_array_elements(h.entry->'match'->'seats') with ordinality t(s, o), (select '${json}'::jsonb m) v)) ` +
      `where h.id = ${gid} and jsonb_typeof(h.entry->'match'->'seats') = 'array';`,
    );
  }
  lines.push('commit;', '');
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, lines.join('\n'));
  console.log(`wrote ${OUT}: ${result.size} games, ${[...result.values()].reduce((n, m) => n + Object.keys(m).length, 0)} seats`);
}

main().catch((e) => { console.error(e); process.exit(1); });
