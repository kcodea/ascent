/**
 * The v2 strength commands (strength v2 design 2026-11-16; docs/superpowers/specs/2026-11-16-strength-v2-design.md):
 * `ref --v2`, `measure --v2` and `validate`. Tooling only: the candidate reference lives in the gitignored tool
 * cache, the game reads none of this, and nothing here writes to the backend.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  createStrengthProbe, runLongEnough, STRENGTH_BANDS, RANK_MEDALS, bandVersionLabel, lastReferenceRound, loadStrengthReference, scoreBoard,
  STRENGTH_SETS, STRENGTH_REF_LAST_ROUND, type StrengthSetId, ROUND_SET_BOARDS, ROUND_SETS_LAST_ROUND, ROUND_SETS_VERSION, MID_GAME_ROUNDS, finalBoardRoundOf, midGameStrengthOf, roundWinsOf, loadRoundSets,
  type BoardSnapshot, type StrengthReference,
} from '@game/sim';
import { liveSets, type SetId } from '@game/content';
import { ROUND_SETS_WINDOW, drawRandomKeys, newestRuns, roundSetSeed, shareOfTopOwner } from './roundSets.lib';
import { getAll, liveRunsOf, loadLivePool, type LivePool, type LiveRun } from './livePool';
import { SET, roundRobin, trimForReference } from './refBuild';
import { PLACE_MIN_GAMES, PLACE_REDRAW_GAMES, REF_PICK_V2, fillThinRound, pickReferenceIndices, referenceBuckets, withStrengthSet } from './refPick.lib';
import { driftOf, inBandV2, peakCapRows, rateRunsV2, rawRoundsOfRun, seatsOf, type RawRound, type RunV2 } from './measureV2.lib';
import { gapCalibration, rateFights, runRecords, type FightRow } from './validate.lib';
import { applyV2Sql, backfillRowsOfRun, backfillV2Sql, rescoreSql, rescoreSummary, rowsThatChanged, type BackfillRow, type RescorePart, type StoredScore } from './backfillV2.lib';
import { roundRowsThatChanged, roundScoreRowsOfRun, type RoundScoreRow, type StoredRoundScore } from './roundScores.lib';

export const REF_V2_VERSION = 'set2-v2';
export const REF_V2_CANDIDATE = 'packages/tools/.cache/strengthReference.v2.candidate.json';
const SCORES_V2_CACHE = 'packages/tools/.cache/strength-scores-v2.json';
const PEAK_CAPS = [60, 70, 80, 90, 95] as const;

const ownerOf = (r: Pick<LiveRun, 'userId' | 'author'>): string | null =>
  (r.userId ? `id:${r.userId}` : r.author && r.author !== 'anon' ? `name:${r.author.toLowerCase()}` : null);
const lastRoundOf = (r: LiveRun): number => r.boards.reduce((m, b) => Math.max(m, b.wave), 0);
const minionsOf = (s: BoardSnapshot): number => s.minions?.length ?? 0;

/** The runs v2 counts: live, of the set, and long enough (round 7). */
async function v2Runs(): Promise<{ runs: LiveRun[]; tooShort: number }> {
  const live = liveRunsOf(await loadLivePool(), SET);
  const runs = live.filter((r) => runLongEnough(lastRoundOf(r)));
  return { runs, tooShort: live.length - runs.length };
}

export function loadCandidateReference(): StrengthReference {
  if (!existsSync(REF_V2_CANDIDATE)) throw new Error('no candidate v2 reference: run `npm run strength -- ref --v2` first');
  return JSON.parse(readFileSync(REF_V2_CANDIDATE, 'utf8')) as StrengthReference;
}

export async function buildReferenceV2(): Promise<void> {
  const { runs, tooShort } = await v2Runs();
  console.log(`live runs ${runs.length + tooShort}, dropped by the 7-round floor ${tooShort}`);
  // One real board with minions per run per round.
  const byRound = new Map<number, { snap: BoardSnapshot; owner: string | null; key: string }[]>();
  for (const r of runs) {
    const seen = new Set<number>();
    for (const b of r.boards) {
      if (seen.has(b.wave)) continue;
      seen.add(b.wave);
      if (minionsOf(b.snapshot) === 0) continue;
      const list = byRound.get(b.wave) ?? [];
      list.push({ snap: b.snapshot, owner: ownerOf(r), key: `${r.key}|${b.wave}` });
      byRound.set(b.wave, list);
    }
  }
  const rounds = [...byRound.keys()].sort((a, b) => a - b);
  const starts = referenceBuckets(new Map(rounds.map((w) => [w, byRound.get(w)!.length])));
  const out: StrengthReference = { version: REF_V2_VERSION, setId: SET, fightsPerRef: 4, waves: {} };
  for (const [i, start] of starts.entries()) {
    const end = starts[i + 1] ?? Infinity;
    const t0 = performance.now();
    // Deterministic order before the round robin (the pool's order is an accident of the fetch).
    const list = rounds.filter((w) => w >= start && w < end).flatMap((w) => byRound.get(w)!).sort((a, b) => a.key.localeCompare(b.key));
    const rr = roundRobin(list.map((x) => x.snap), start);
    const order = list.map((x, k) => ({ ...x, s: rr[k]! })).sort((x, y) => x.s - y.s || x.key.localeCompare(y.key));
    const picks = pickReferenceIndices(order.map((x) => x.owner), REF_PICK_V2);
    out.waves[String(start)] = picks.map((k) => trimForReference(order[k]!.snap));
    const per = new Map<string, number>();
    for (const k of picks) per.set(order[k]!.owner ?? '(none)', (per.get(order[k]!.owner ?? '(none)') ?? 0) + 1);
    console.log(`wave ${start}: ${list.length} boards, round robin ${Math.round(performance.now() - t0)} ms, ${picks.length} refs, most from one player ${Math.max(...per.values())}`);
  }
  mkdirSync(dirname(REF_V2_CANDIDATE), { recursive: true });
  const text = JSON.stringify(out);
  writeFileSync(REF_V2_CANDIDATE, text);
  console.log(`wrote ${REF_V2_CANDIDATE} (${Math.round(text.length / 1024)} KB). NOT committed, NOT read by the game.`);
}

/** The file the GAME reads the round sets from (a lazy chunk of the web build). */
export const ROUND_SETS_FILE = 'packages/sim/src/lobby/strengthReference.rounds.v1.json';

/**
 * `roundsets`: draw the ROUND SETS (R-RESULTS-STRENGTH-MID-01, R-RESULTS-STRENGTH-FINAL-01) from the cached pool and
 * write them where the game reads them. The body is the newest 500 recorded games a table can be seated from
 * (owner 2026-12-01: "sample from within the 500 most recent snapshots, the same body of boards available to play
 * against"). For each of rounds 1 to 15: 100 boards at random (seeded), from the real boards with minions those
 * games fielded that round, one per game. Then it scores every game of the body against the new sets and prints the
 * spread of both numbers, so what players will see is known before the file is committed. Nothing is written to the
 * backend.
 */
export async function buildRoundSets(): Promise<void> {
  const pool = await loadLivePool();
  // The pool arrives in id order (oldest first); the server's window is the newest eligible runs of the set by id.
  const eligible = pool.runs.filter((r) => r.eligible && r.setId === SET);
  const body = newestRuns(eligible, ROUND_SETS_WINDOW);
  const serverLive = eligible.filter((r) => r.live);
  const sameAsServer = serverLive.length === body.length && serverLive.every((r, i) => r.key === body[i]!.key);
  console.log(`eligible games ${eligible.length}; the body is the newest ${body.length}; the server's live window is ${serverLive.length} games${sameAsServer ? ' (the same games)' : serverLive.every((r) => body.some((b) => b.key === r.key)) ? ' (all inside the body)' : ' (NOT all inside the body: check the order)'}`);
  if (body.length < ROUND_SETS_WINDOW) console.log(`  note: fewer than ${ROUND_SETS_WINDOW} eligible games exist`);
  const all = shareOfTopOwner(body.map(ownerOf));
  console.log(`  ${all.distinct} players in the body, the largest holds ${Math.round(all.top * 100)}%`);

  const out: StrengthReference = { version: ROUND_SETS_VERSION, setId: SET, fightsPerRef: 1, drawPoints: 1, waves: {} };
  for (let round = 1; round <= ROUND_SETS_LAST_ROUND; round++) {
    const byKey = new Map<string, { snap: BoardSnapshot; owner: string | null }>();
    for (const r of body) {
      const b = r.boards.find((x) => x.wave === round); // the first board of the round, as a seat fields it
      if (b && minionsOf(b.snapshot) > 0) byKey.set(`${r.key}|${round}`, { snap: b.snapshot, owner: ownerOf(r) });
    }
    const picked = drawRandomKeys([...byKey.keys()], ROUND_SET_BOARDS, roundSetSeed(ROUND_SETS_VERSION, round));
    if (picked.length < ROUND_SET_BOARDS) throw new Error(`round ${round}: only ${picked.length} boards in the body, ${ROUND_SET_BOARDS} needed`);
    out.waves[String(round)] = picked.map((k) => trimForReference(byKey.get(k)!.snap));
    const share = shareOfTopOwner(picked.map((k) => byKey.get(k)!.owner));
    console.log(`round ${String(round).padStart(2)}: ${String(byKey.size).padStart(3)} boards in the body, drew ${picked.length}; ${share.distinct} players, the largest holds ${Math.round(share.top * 100)}%`);
  }
  const text = JSON.stringify(out);
  writeFileSync(ROUND_SETS_FILE, text);
  console.log(`wrote ${ROUND_SETS_FILE} (${Math.round(text.length / 1024)} KB), version ${out.version}`);

  // What the body's own games score against the sets.
  const t0 = performance.now();
  const q = (xs: number[], p: number): number => { const a = [...xs].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))] ?? 0; };
  const spread = (xs: number[]): string => (xs.length ? `min ${q(xs, 0)}  p10 ${q(xs, 0.1)}  p25 ${q(xs, 0.25)}  median ${q(xs, 0.5)}  p75 ${q(xs, 0.75)}  p90 ${q(xs, 0.9)}  max ${Math.max(...xs)}` : 'none');
  const winsAt = (b: { snapshot: BoardSnapshot } | undefined, round: number): number | null => {
    if (!b) return null;
    if (minionsOf(b.snapshot) === 0) return 0;
    return roundWinsOf(scoreBoard(b.snapshot, out), round);
  };
  const mids: number[] = [];
  const finals: number[] = [];
  const finalsByEnd = new Map<number, number[]>();
  for (const r of body) {
    const rounds: { round: number; value: number }[] = [];
    for (const round of MID_GAME_ROUNDS) { const w = winsAt(r.boards.find((x) => x.wave === round), round); if (w !== null) rounds.push({ round, value: w }); }
    const mid = midGameStrengthOf(rounds);
    if (mid !== null) mids.push(mid);
    // The final board: the board of the round the game ended on, or its round 15 board when it went past round 15.
    const last = lastRoundOf(r);
    const at = finalBoardRoundOf(last);
    const fin = winsAt(r.boards.find((x) => x.wave === at), at);
    if (fin !== null) { finals.push(fin); const g = finalsByEnd.get(Math.min(last, 16)) ?? []; g.push(fin); finalsByEnd.set(Math.min(last, 16), g); }
  }
  console.log(`\nscored the ${body.length} games of the body in ${Math.round((performance.now() - t0) / 1000)} s`);
  console.log(`MID GAME STRENGTH: games with a number ${mids.length}, without (did not reach round 9) ${body.length - mids.length}`);
  console.log(`  ${spread(mids)}`);
  console.log(`FINAL BOARD STRENGTH: games with a number ${finals.length}`);
  console.log(`  ${spread(finals)}`);
  for (const end of [...finalsByEnd.keys()].sort((a, b) => a - b)) {
    const xs = finalsByEnd.get(end)!;
    console.log(`  ended on round ${end === 16 ? '16+ (scored at 15)' : String(end)}: ${xs.length} games, median ${q(xs, 0.5)}`);
  }
}

/** Where a Location's own two reference files live (Set 2's predate this and keep their names). */
export const setReferenceFiles = (version: string, rounds: string): { ref: string; rounds: string } => ({
  ref: `strengthReference.${version.replace('-', '.')}.json`,
  rounds: `strengthReference.rounds.${rounds.replace('-rounds-', '.')}.json`,
});
const LOBBY_DIR = 'packages/sim/src/lobby/';

/** The recorded games of `set` its references are drawn from. */
const gamesOf = (pool: LivePool, set: SetId): LiveRun[] =>
  newestRuns(pool.runs.filter((r) => r.eligible && r.setId === set && runLongEnough(lastRoundOf(r))), ROUND_SETS_WINDOW);

/**
 * BOTH references of a young Location, from its own recorded games only (owner 2026-12-17: "only score cascades boards
 * against cascades boards"; R-STRENGTH-SET-01). Every round 1 to 15 keeps its own boards:
 *  - the board reference: up to 40 a round, 4 fights each, picked as Set 2's are; round 15 also takes later rounds' boards;
 *  - the round sets: up to 100 random boards of the round, one a game, one fight each.
 * A round with fewer boards fights them again with new dice (`repeatTo`), so a score is always out of 160 and 100. A round
 * with fewer than `THIN_ROUND_BOARDS` first takes the final boards of games that ended before it (`fillThinRound`).
 * Build again, with new version names, once the Location has the games for full sets. Reads only; writes the two files.
 */
export function buildSetReferences(pool: LivePool, set: SetId, version: string, roundsVersion: string): { ref: string; rounds: string } {
  if (set === SET) throw new Error('Set 2 has its own commands: ref --v2 and roundsets');
  const body = gamesOf(pool, set);
  const ref: StrengthReference = { version, setId: set, fightsPerRef: 4, repeatTo: REF_PICK_V2.total, waves: {} };
  const sets: StrengthReference = { version: roundsVersion, setId: set, fightsPerRef: 1, drawPoints: 1, repeatTo: ROUND_SET_BOARDS, waves: {} };
  type Pick = { key: string; snap: BoardSnapshot; owner: string | null };
  /** Each game's last board with minions on it. */
  const finals = body.flatMap((r) => {
    const b = r.boards.filter((x) => minionsOf(x.snapshot) > 0).sort((a, z) => z.wave - a.wave)[0];
    return b ? [{ key: r.key, lastRound: lastRoundOf(r), pick: { key: `${r.key}|${b.wave}`, snap: { ...b.snapshot, wave: b.wave }, owner: ownerOf(r) } }] : [];
  });
  const share0 = shareOfTopOwner(body.map(ownerOf));
  console.log(`${set}: ${body.length} games, ${share0.distinct} players (the largest played ${Math.round(share0.top * 100)}%)`);
  for (let round = 1; round <= STRENGTH_REF_LAST_ROUND; round++) {
    const byKey = new Map<string, Pick>();
    const list: Pick[] = [];
    for (const r of body) {
      const seen = new Set<number>();
      for (const b of r.boards) {
        if (seen.has(b.wave) || (round === STRENGTH_REF_LAST_ROUND ? b.wave < round : b.wave !== round)) continue;
        seen.add(b.wave);
        if (minionsOf(b.snapshot) === 0) continue;
        const pick: Pick = { key: `${r.key}|${b.wave}`, snap: b.snapshot, owner: ownerOf(r) };
        list.push(pick);
        if (b.wave === round) byKey.set(pick.key, pick);
      }
    }
    const added = fillThinRound(finals, round, byKey.size);
    for (const f of finals) if (added.includes(f.key)) { list.push(f.pick); byKey.set(f.pick.key, f.pick); }
    if (!byKey.size) throw new Error(`round ${round}: ${set} has no recorded board yet`);
    list.sort((a, b) => a.key.localeCompare(b.key));
    const rr = roundRobin(list.map((x) => x.snap), round, set);
    const order = list.map((x, k) => ({ ...x, s: rr[k]! })).sort((x, y) => x.s - y.s || x.key.localeCompare(y.key));
    ref.waves[String(round)] = pickReferenceIndices(order.map((x) => x.owner), REF_PICK_V2).map((k) => trimForReference(order[k]!.snap));
    const picked = drawRandomKeys([...byKey.keys()], ROUND_SET_BOARDS, roundSetSeed(roundsVersion, round));
    sets.waves[String(round)] = picked.map((k) => trimForReference(byKey.get(k)!.snap));
    const share = shareOfTopOwner(picked.map((k) => byKey.get(k)!.owner));
    console.log(`round ${String(round).padStart(2)}: ${ref.waves[String(round)]!.length} reference boards, ${picked.length} in the round set${added.length ? `, ${added.length} of them final boards of games that had ended` : ''} (the largest player holds ${Math.round(share.top * 100)}%)`);
  }
  const files = setReferenceFiles(version, roundsVersion);
  for (const [file, data] of [[files.ref, ref], [files.rounds, sets]] as const) {
    const text = JSON.stringify(data);
    writeFileSync(LOBBY_DIR + file, text);
    console.log(`wrote ${LOBBY_DIR}${file} (${Math.round(text.length / 1024)} KB)`);
  }
  return files;
}

const PLACE_NAMES: Partial<Record<SetId, string>> = { set7: 'Cascades', set8: 'The Sunken Archive', set9: 'The Emberforge' };
/** How far each Season 1 location is from its own scores. */
export function placeCounts(pool: LivePool): { set: SetId; name: string; games: number; scored: boolean; ready: boolean }[] {
  return liveSets().filter((s) => s.borrowsNewest).map((s) => {
    const games = gamesOf(pool, s.id).length;
    const scored = s.id in STRENGTH_SETS;
    return { set: s.id, name: PLACE_NAMES[s.id] ?? s.name, games, scored, ready: !scored && games >= PLACE_MIN_GAMES };
  });
}
export function printPlaces(pool: LivePool): void {
  for (const p of placeCounts(pool)) {
    console.log(`${p.name} (${p.set}): ${p.games} recorded games. ` + (p.scored
      ? `Scored.${p.games >= PLACE_REDRAW_GAMES ? ` It has ${PLACE_REDRAW_GAMES} or more: draw its files again under new version names if they came from fewer.` : ''}`
      : p.ready ? 'READY to be scored: npm run strength -- places' : `Not scored until it has ${PLACE_MIN_GAMES}.`));
  }
}

/**
 * `places`: give every Season 1 location that has reached `PLACE_MIN_GAMES` its own references (R-SEASON-05): the two files and
 * its entry in strengthSets.ts. `--check` only counts. Then `rescore --set <id>` writes the scores of its recorded games.
 */
export async function scorePlaces(checkOnly: boolean): Promise<void> {
  const pool = await loadLivePool(true);
  printPlaces(pool);
  if (checkOnly) return;
  const file = `${LOBBY_DIR}strengthSets.ts`;
  for (const p of placeCounts(pool).filter((x) => x.ready)) {
    const [version, rounds] = [`${p.set}-v1`, `${p.set}-rounds-v1`];
    const files = buildSetReferences(pool, p.set, version, rounds);
    writeFileSync(file, withStrengthSet(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), p.set, version, rounds, files));
    console.log(`${p.name} is in strengthSets.ts. Next: npm run strength -- rescore --set ${p.set} --out supabase/backfill/${p.set}-scores.sql`);
  }
}

/** Score every fielded round of the v2 runs against the candidate reference (cached per reference file). */
async function rateLive(): Promise<{ rated: RunV2[]; raws: RawRound[]; tooShort: number; ref: StrengthReference; bucketOf: (round: number) => number; lastRef: number }> {
  const { runs, tooShort } = await v2Runs();
  const refText = existsSync(REF_V2_CANDIDATE) ? readFileSync(REF_V2_CANDIDATE, 'utf8') : '';
  const ref = loadCandidateReference();
  const stamp = createHash('sha1').update(refText).digest('hex');
  const refRounds = Object.keys(ref.waves).map(Number).sort((a, b) => a - b);
  const lastRef = refRounds[refRounds.length - 1]!;
  /** The reference round a round is scored against (its own, else the nearest below; the last covers the rest). */
  const bucketOf = (round: number): number => refRounds.filter((w) => w <= round).pop() ?? refRounds[0]!;
  let cache: { stamp: string; scores: Record<string, number> } = { stamp, scores: {} };
  if (existsSync(SCORES_V2_CACHE)) {
    const c = JSON.parse(readFileSync(SCORES_V2_CACHE, 'utf8')) as typeof cache;
    if (c.stamp === stamp) cache = c;
  }
  let fights = 0;
  let unscorable = 0;
  const t0 = performance.now();
  const raws: RawRound[] = [];
  for (const run of runs) {
    const first = new Map<number, BoardSnapshot>();
    for (const b of run.boards) if (!first.has(b.wave)) first.set(b.wave, b.snapshot);
    raws.push(...rawRoundsOfRun({ key: run.key, boards: [...first].map(([wave, s]) => ({ wave, minions: minionsOf(s) })) }, lastRef, (boardWave, atRound) => {
      const k = `${run.key}|${boardWave}|${atRound}`;
      const hit = cache.scores[k];
      if (typeof hit === 'number') return hit;
      const probe = createStrengthProbe({ ...first.get(boardWave)!, wave: boardWave }, ref, atRound);
      probe.step(probe.total());
      const res = probe.result();
      if (!res) unscorable++;
      fights += probe.total();
      return (cache.scores[k] = res ? res.raw : 0);
    }));
  }
  if (fights > 0) {
    mkdirSync(dirname(SCORES_V2_CACHE), { recursive: true });
    writeFileSync(SCORES_V2_CACHE, JSON.stringify(cache));
    console.log(`scored ${fights} fights in ${Math.round((performance.now() - t0) / 1000)} s (${((performance.now() - t0) / fights).toFixed(3)} ms per fight)`);
  }
  if (unscorable) console.log(`WARNING: ${unscorable} boards could not be scored and count as raw 0`);
  const owners = new Map(runs.map((r) => [r.key, ownerOf(r)] as const));
  return { rated: rateRunsV2(raws, owners, bucketOf), raws, tooShort, ref, bucketOf, lastRef };
}

const q = (xs: readonly number[], p: number): number => { const a = [...xs].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))] ?? 0; };
function corr(xs: readonly number[], ys: readonly number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n; const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0; let sxx = 0; let syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i]! - mx) * (ys[i]! - my); sxx += (xs[i]! - mx) ** 2; syy += (ys[i]! - my) ** 2; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;
}

export async function measureV2(): Promise<void> {
  const { rated, raws, tooShort, ref, bucketOf } = await rateLive();
  console.log(`\nSTRENGTH V2 MEASURE (candidate reference ${ref.version}, ${ref.fightsPerRef} fights per reference board)`);
  console.log(`runs measured ${rated.length}; live runs dropped by the 7-round floor ${tooShort}`);

  console.log('\nDRIFT (real boards against the reference; RE-BASELINE when the median is over 0.60 or the 90th percentile over 0.92)');
  const realByBucket = new Map<number, number[]>();
  for (const r of raws) {
    if (r.carried) continue;
    const list = realByBucket.get(bucketOf(r.round)) ?? [];
    list.push(r.raw);
    realByBucket.set(bucketOf(r.round), list);
  }
  for (const w of [...realByBucket.keys()].sort((a, b) => a - b)) {
    const xs = realByBucket.get(w)!;
    const d = driftOf(xs);
    console.log(`  round ${w}: ${xs.length} boards, median ${d.median.toFixed(3)}, p90 ${d.p90.toFixed(3)}, distinct ${new Set(xs).size}${d.rebaseline ? '  RE-BASELINE' : ''}`);
  }

  const both = rated.filter((r) => r.early !== null && r.late !== null);
  console.log(`\nEARLY vs LATE correlation over ${both.length} runs: ${corr(both.map((r) => r.early!), both.map((r) => r.late!)).toFixed(2)} (every run has a LATE rating: ${rated.every((r) => r.late !== null)})`);

  console.log('\nBANDS (today\'s band table on the v2 ratings): runs in band / players / seats at up to 3 per player');
  for (const medal of RANK_MEDALS) {
    const band = STRENGTH_BANDS[medal];
    const inBand = rated.filter((r) => inBandV2(r, band));
    console.log(`  ${medal.padEnd(9)} ${bandVersionLabel(band).padEnd(14)}: ${inBand.length} runs, ${new Set(inBand.map((r) => r.owner)).size} players, ${seatsOf(inBand)} seats`);
  }

  console.log('\nPEAK CAPS (a run is removed when its best real board from round 4 on is over the cap): runs left / removed / seats left');
  for (const medal of RANK_MEDALS) {
    const rows = peakCapRows(rated, STRENGTH_BANDS[medal], PEAK_CAPS);
    console.log(`  ${medal.padEnd(9)} ${rows.map((r) => `cap ${r.cap}: ${r.runs} left, ${r.removed} removed, ${r.seats} seats`).join(' | ')}`);
  }

  console.log('\nWHAT A PLAYER CAN FACE (the board each in-band run fields that round, carried final boards included: median / 90th percentile / strongest)');
  for (const medal of RANK_MEDALS) {
    const inBand = rated.filter((r) => inBandV2(r, STRENGTH_BANDS[medal]));
    const cells: string[] = [];
    for (let round = 1; round <= 15; round++) {
      const xs = inBand.flatMap((r) => r.rounds.filter((x) => x.round === round).map((x) => x.value));
      if (xs.length) cells.push(`r${round} ${q(xs, 0.5)}/${q(xs, 0.9)}/${Math.max(...xs)}`);
    }
    console.log(`  ${medal.padEnd(9)} ${cells.join('  ')}`);
  }
}

export const BACKFILL_V2_OUT = 'packages/tools/.cache/strength-backfill-v2.sql';
export const APPLY_V2_OUT = 'packages/tools/.cache/strength-v2-apply.sql';
const MIGRATION_V2 = 'supabase/migrations/2026-11-23-strength-v2.sql';

/** Score EVERY pool board of the set (live or not) against the COMMITTED reference, plus each run's carried rounds,
 *  and write the SQL file an owner runs. Never writes to the backend. */
export async function backfillV2(): Promise<void> {
  const pool = await loadLivePool();
  const ref = await loadStrengthReference();
  const lastRef = lastReferenceRound(ref);
  const rows: BackfillRow[] = [];
  let fights = 0;
  const t0 = performance.now();
  const runs = pool.runs.filter((r) => r.setId === SET);
  for (const run of runs) {
    const first = new Map<number, BoardSnapshot>();
    for (const b of run.boards) if (!first.has(b.wave)) first.set(b.wave, b.snapshot);
    rows.push(...backfillRowsOfRun(run.boards.map((b) => ({ rowId: b.rowId, wave: b.wave, minions: minionsOf(b.snapshot) })), lastRef, ref.version, (boardWave, atRound) => {
      const s = scoreBoard({ ...first.get(boardWave)!, wave: boardWave, setId: SET }, ref, atRound);
      if (s) fights += s.fights;
      return s ? { raw: s.raw, refWave: s.wave } : null;
    }));
  }
  mkdirSync(dirname(BACKFILL_V2_OUT), { recursive: true });
  writeFileSync(BACKFILL_V2_OUT, backfillV2Sql(ref.version, rows));
  console.log(`scored ${runs.length} runs, ${rows.length} boards, ${fights} fights in ${Math.round((performance.now() - t0) / 1000)} s`);
  writeFileSync(APPLY_V2_OUT, applyV2Sql(readFileSync(MIGRATION_V2, 'utf8'), ref.version, rows));
  console.log(`wrote ${APPLY_V2_OUT}: the strength v2 migration with this backfill inside its transaction. FIRST APPLY: an OWNER runs this one file, then Ship Ascent.`);
  console.log(`wrote ${BACKFILL_V2_OUT}: the backfill alone, for a later top-up (then select public.pool_refresh_dirty();).`);
}

export const RESCORE_OUT = 'supabase/backfill/rescore.sql';

/**
 * RE-SCORE AFTER A RELEASE (owner 2026-12-01: "build the re-score into ship ascent"; R-STRENGTH-RESCORE-01). Score every
 * LIVE board with the checked-out rules and write an UPDATE for only the rows whose stored score no longer matches.
 * It always fetches the pool first: the comparison is against what the database holds now. With nothing changed it
 * writes no file (and removes a stale one, so an old file is never applied by mistake). Never writes to the backend.
 * Runs outside the window are left alone: they are never seated or ranked (`backfill` covers the whole pool).
 */
export async function rescore(out: string = RESCORE_OUT, label = '', only?: StrengthSetId): Promise<void> {
  const pool = await loadLivePool(true);
  if (existsSync(out)) rmSync(out);
  const parts: { strength: RescorePart<BackfillRow>; round: RescorePart<RoundScoreRow> }[] = [];
  for (const set of only ? [only] : Object.keys(STRENGTH_SETS) as StrengthSetId[]) parts.push(await rescoreSet(pool, set));
  const changed = parts.filter((p) => p.strength.rows.length || p.round.rows.length);
  printPlaces(pool);
  if (!changed.length) {
    console.log('RESCORE: every stored score already matches the current rules. Nothing to apply.');
    return;
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, rescoreSql(changed.map((p) => p.strength), changed.map((p) => p.round), label));
  console.log(`RESCORE: wrote ${out}. An OWNER applies it (nothing was written to the backend).`);
}

/** One Location's part of the re-score: its live boards against its own references (R-STRENGTH-SET-01). */
async function rescoreSet(pool: LivePool, set: StrengthSetId): Promise<{ strength: RescorePart<BackfillRow>; round: RescorePart<RoundScoreRow> }> {
  const ref = await loadStrengthReference(set);
  const lastRef = lastReferenceRound(ref);
  const runs = liveRunsOf(pool, set);
  const rows: BackfillRow[] = [];
  const stored = new Map<string, StoredScore>();
  let fights = 0;
  const t0 = performance.now();
  for (const run of runs) {
    const first = new Map<number, BoardSnapshot>();
    for (const b of run.boards) { if (!first.has(b.wave)) first.set(b.wave, b.snapshot); if (b.stored) stored.set(b.rowId, b.stored); }
    rows.push(...backfillRowsOfRun(run.boards.map((b) => ({ rowId: b.rowId, wave: b.wave, minions: minionsOf(b.snapshot) })), lastRef, ref.version, (boardWave, atRound) => {
      const s = scoreBoard({ ...first.get(boardWave)!, wave: boardWave, setId: set }, ref, atRound);
      if (s) fights += s.fights;
      return s ? { raw: s.raw, refWave: s.wave } : null;
    }));
  }
  console.log(`${set}: re-scored ${runs.length} live runs, ${rows.length} boards, ${fights} fights in ${Math.round((performance.now() - t0) / 1000)} s`);
  const changed = rowsThatChanged(rows, stored, ref.version);

  // THE ROUND SCORES (R-LOBBY-23): each board of rounds 1 to 15 against the 100 boards of its round. The medal limits
  // read the Mid Game and Final Board Strength made from these, so they go stale after a balance change the same way.
  const sets = await loadRoundSets(set);
  const roundRows: RoundScoreRow[] = [];
  const storedRound = new Map<string, StoredRoundScore>();
  let roundFights = 0;
  const t1 = performance.now();
  for (const run of runs) {
    const first = new Map<number, BoardSnapshot>();
    for (const b of run.boards) { if (!first.has(b.wave)) first.set(b.wave, b.snapshot); if (b.storedRound) storedRound.set(b.rowId, b.storedRound); }
    roundRows.push(...roundScoreRowsOfRun(run.boards.map((b) => ({ rowId: b.rowId, wave: b.wave, minions: minionsOf(b.snapshot) })), ROUND_SETS_LAST_ROUND, (round) => {
      const s = scoreBoard({ ...first.get(round)!, wave: round, setId: set }, sets);
      if (s) roundFights += s.fights;
      return roundWinsOf(s, round, sets.version);
    }));
  }
  console.log(`round scores: ${roundRows.filter((r) => r.wins !== null).length} boards, ${roundFights} fights in ${Math.round((performance.now() - t1) / 1000)} s`);
  const roundChanged = roundRowsThatChanged(roundRows, storedRound, sets.version);

  const sum = rescoreSummary(changed, stored, ref.version);
  let roundLargest = 0;
  for (const r of roundChanged) { const s = storedRound.get(r.rowId); if (r.wins !== null && s?.wins != null && s.ref === sets.version) roundLargest = Math.max(roundLargest, Math.abs(r.wins - s.wins)); }
  console.log(`RESCORE ${set}: strength: ${changed.length} of ${rows.length} board rows changed: ${sum.moved} moved (the largest by ${(sum.largest * 100).toFixed(1)} points of win rate), ${sum.newlyScored} had no current score, ${sum.carriedOnly} differ only in a carried score.`);
  console.log(`RESCORE ${set}: round scores: ${roundChanged.length} of ${roundRows.length} board rows changed (the largest by ${roundLargest} fights of 100).`);
  return { strength: { version: ref.version, rows: changed }, round: { version: sets.version, rows: roundChanged } };
}

export async function validate(): Promise<void> {
  const { rated, lastRef } = await rateLive();
  const at = new Map<string, number>();
  for (const r of rated) for (const x of r.rounds) at.set(`${r.key}|${x.round}`, x.value);
  const fights = await getAll<FightRow>('lobby_fights?select=round,run_a,run_b,outcome&order=id.asc');
  const measured = new Set(rated.map((r) => r.key));
  // Past the last reference round a run whose recording has ended still fields its final board: the value it
  // carries at the last reference round stands for every later round.
  const res = rateFights(fights, (key, round) => at.get(`${key}|${round}`) ?? (round > lastRef ? at.get(`${key}|${lastRef}`) ?? null : null), (key) => measured.has(key));
  console.log(`\nSTRENGTH V2 VALIDATE: fights read ${fights.length}, rated ${res.rated.length}, skipped: generated seat ${res.skipped.generated}, a run outside the live window ${res.skipped.runNotMeasured}, a round with no percentile ${res.skipped.roundNotMeasured}`);

  console.log('\nHOW OFTEN THE STRONGER BOARD REALLY WON, by percentile gap');
  for (const row of gapCalibration(res.rated)) console.log(`  gap ${row.bucket.padEnd(6)}: ${String(row.fights).padStart(5)} fights, stronger board won ${(100 * row.strongerWinRate).toFixed(1)}%`);

  const rec = runRecords(res.rated);
  const MIN = 20;
  const byKey = new Map(rated.map((r) => [r.key, r] as const));
  const rows = [...rec].flatMap(([key, v]) => {
    const r = byKey.get(key);
    if (!r) return [];
    return [
      ...(v.early.fights >= MIN && r.early !== null ? [{ key, half: 'early', rating: r.early, rate: v.early.points / v.early.fights, fights: v.early.fights }] : []),
      ...(v.late.fights >= MIN && r.late !== null ? [{ key, half: 'late', rating: r.late, rate: v.late.points / v.late.fights, fights: v.late.fights }] : []),
    ];
  });
  for (const half of ['early', 'late']) {
    const xs = rows.filter((r) => r.half === half);
    console.log(`\n${half.toUpperCase()} rating vs real ${half} win rate over ${xs.length} runs with at least ${MIN} fights: correlation ${xs.length < 3 ? 'n/a (too few runs)' : corr(xs.map((r) => r.rating), xs.map((r) => r.rate)).toFixed(2)}`);
  }
  console.log('\nRUNS WHOSE RESULTS DISAGREE MOST WITH THEIR RATING (rating / real win rate / fights)');
  for (const r of [...rows].sort((a, b) => Math.abs(b.rating / 100 - b.rate) - Math.abs(a.rating / 100 - a.rate)).slice(0, 20)) {
    console.log(`  ${r.key} ${r.half}: rating ${r.rating}, won ${(100 * r.rate).toFixed(0)}% of ${r.fights}`);
  }
}
