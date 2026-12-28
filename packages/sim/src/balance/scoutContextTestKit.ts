/** What the scouting tests share: the self-play manifest and a pilot that keeps what it was shown (R-CI-SPEED-01). */
import { GREEDY_PILOT } from './pilots';
import type { ExperimentIdentity, ExperimentManifest, SeatContext, SeatPilot } from './types';

export const identity: ExperimentIdentity = { schemaVersion: 1, engineRevision: 'test', dirtyDigest: '', contentDigest: '', poolDigest: '', effectDigest: '', manifestDigest: '' };
export const selfPlayManifest: ExperimentManifest = {
  schemaVersion: 1, name: 'scout selfplay', mode: 'selfPlayLobby', setId: 'set2',
  policy: { id: 'greedy', budget: { depth: 1, beam: 1, maxNodes: 1, positionCandidates: 1 } },
  seeds: { start: 1, count: 1 }, corpus: undefined, fightRules: 'corrected',
};

/** A pilot that plays greedy and keeps every context it was handed. */
export function capturing(): SeatPilot & { seen: SeatContext[] } {
  const seen: SeatContext[] = [];
  return { id: 'greedy', seen, decide: (run, ctx) => { if (seen[seen.length - 1] !== ctx) seen.push(ctx); return GREEDY_PILOT.decide(run, ctx); } };
}
