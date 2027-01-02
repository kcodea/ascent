/**
 * `npm run versus:parity`: rebuild the Versus resolver fixture (only when its INPUTS should change).
 *
 * `packages/sim/src/versus/fixtures/parity.v1.json` holds real prepared sides: pairs of greedy self-play seats, each turn
 * ended through `faceOmen { deferFight: true }`, captured across early, mid and late rounds and across sets. The sim's
 * and the Versus Worker's tests re-resolve them. Inputs only, never a stored digest, so a content change cannot make it stale.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentRevision, type SetId } from '@game/content';
import { createRun, reduce, resolveVersusFight, type PreparedCombatSide, type RunState } from '@game/sim';
import { GREEDY_PILOT } from '@game/sim/balance/pilots';
import { playRecruitTurn } from '@game/sim/balance/seatRunner';
import { NOOP_RECORDER } from '@game/sim/balance/types';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '../../..');
const FIXTURE = join(root, 'packages/sim/src/versus/fixtures/parity.v1.json');

interface ParityCase {
  name: string;
  matchSeed: number;
  round: number;
  p1: PreparedCombatSide;
  p2: PreparedCombatSide;
}
interface ParityFixture {
  version: 1;
  note: string;
  generatedAtContent: string;
  cases: ParityCase[];
}

/** One greedy self-play match; captures the parked sides at the listed rounds. */
function playMatch(name: string, seed: number, heroes: [string, string], setId: SetId, captureAt: number[], rounds: number): ParityCase[] {
  let a: RunState = createRun(seed * 2 + 1, heroes[0], 'lobby', undefined, setId);
  let b: RunState = createRun(seed * 2 + 2, heroes[1], 'lobby', undefined, setId);
  const out: ParityCase[] = [];
  for (let round = 1; round <= rounds; round++) {
    const ta = playRecruitTurn(a, GREEDY_PILOT, { seatId: 'p1', round, scoutedOpponent: null }, NOOP_RECORDER, { maxActionsPerTurn: 120, lobbyId: name });
    const tb = playRecruitTurn(b, GREEDY_PILOT, { seatId: 'p2', round, scoutedOpponent: null }, NOOP_RECORDER, { maxActionsPerTurn: 120, lobbyId: name });
    if (ta.failure || tb.failure) throw new Error(`${name} round ${round}: ${ta.failure ?? tb.failure}`);
    const p1 = ta.run.pendingCombatSide!;
    const p2 = tb.run.pendingCombatSide!;
    if (captureAt.includes(round)) out.push({ name: `${name} r${round}`, matchSeed: seed, round, p1: structuredClone(p1), p2: structuredClone(p2) });
    const fight = resolveVersusFight({ matchSeed: seed, round, p1, p2 });
    a = reduce(ta.run, { type: 'resolveCombat', fight: { result: fight.p1, damageTaken: 0 } });
    b = reduce(tb.run, { type: 'resolveCombat', fight: { result: fight.p2, damageTaken: 0 } });
  }
  return out;
}

function generate(): void {
  const cases = [
    ...playMatch('set2 warden-vs-indy', 1001, ['warden', 'indy'], 'set2', [1, 4, 8, 12], 12),
    ...playMatch('set2 keshi-vs-warden', 2002, ['keshi', 'warden'], 'set2', [3, 7, 11], 11),
    ...playMatch('set3 indy-vs-keshi', 3003, ['indy', 'keshi'], 'set3', [2, 6, 10, 14], 14),
    ...playMatch('set1 warden-vs-warden', 4004, ['warden', 'warden'], 'set1', [5, 9], 9),
  ];
  const fixture: ParityFixture = {
    version: 1,
    note: 'Versus resolver parity inputs (packages/tools/src/versus-parity.ts). Inputs only: every check re-resolves in Node from source.',
    generatedAtContent: contentRevision(),
    cases,
  };
  mkdirSync(dirname(FIXTURE), { recursive: true });
  writeFileSync(FIXTURE, JSON.stringify(fixture) + '\n', 'utf8');
  console.log(`wrote ${cases.length} cases to ${FIXTURE} (${Math.round(JSON.stringify(fixture).length / 1024)} KB)`);
}

generate();
