import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OPPONENT_POOL, createLobbyRun, currentTrial, playableHeroes, resetLobbyDrivers, DEFAULT_PRACTICE_CONFIG } from '@game/sim';
import { rankedAbandonOf, rankedRunIdForFinish } from './ratedRun';
import { unratedReasonOf } from './rankSource';
import { pendingLocation, pendingSetId } from '../locationReveal/pendingLocation';
import { leaveKindOf } from '../gameMenuParts';

/**
 * UNRANKED (owner 2026-12-02): an Unranked game never touches rank or MMR (R-UNRANKED-01) and carries its queue into every
 * record it leaves (R-UNRANKED-04).
 */
const HERO = playableHeroes()[0]!.id;
const trial = currentTrial()!;
const here = (f: string): string => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');

afterEach(() => { OPPONENT_POOL.length = 0; });

describe('an Unranked game is never rated', () => {
  it('no rank request at the finish, and leaving it costs nothing', () => {
    const run = createLobbyRun(4242, HERO, {}, 'lobby', undefined, undefined, undefined, { trialId: trial.id });
    resetLobbyDrivers(run.lobby!.seats);
    expect(rankedRunIdForFinish(run, 1)).toBeNull();
    expect(rankedAbandonOf({ ...run, phase: 'recruit' }, true)).toBeNull();
  });
  it('the end screen says why: Unranked', () => {
    expect(unratedReasonOf('lobby', true, true)).toBe('Unranked');
    expect(unratedReasonOf('lobby', true)).toBe('No opponents reached');
    expect(unratedReasonOf('practice', false, false)).toBe('Practice');
  });
});

describe('the pending game is at the trial location', () => {
  it('a trial pick names its set and place; a Ranked pick keeps the live set', () => {
    const base = { pendingMode: 'lobby', pendingSeed: 9, practiceDraft: DEFAULT_PRACTICE_CONFIG };
    expect(pendingSetId({ ...base, pendingTrial: 'outskirts-summit' })).toBe('set2');
    expect(pendingLocation({ ...base, pendingTrial: 'outskirts-summit' })?.setId).toBe('set2');
    // The standard Unranked game (R-UNRANKED-07) names no set: it is played at the live location, like Ranked.
    expect(pendingSetId({ ...base, pendingTrial: trial.id })).toBe(pendingSetId(base));
    expect(pendingSetId({ ...base, pendingTrial: 'gone' })).toBe(pendingSetId(base));
  });
  it('the Unranked hero select is never the ranked one (no abandon), even with a ranked entry owed', () => {
    const s = { replaying: false, showTitle: false, run: { mode: 'lobby' }, heroChoices: ['a'], pendingMode: 'lobby', rankedEntry: { runId: 'r' } } as never;
    expect(leaveKindOf(s, false)).toBe('abandon');
    expect(leaveKindOf({ ...(s as object), pendingTrial: trial.id } as never, false)).toBe('run');
  });
});

describe('the queue rides every record (R-UNRANKED-04)', () => {
  const store = here('../store.ts');
  const remote = here('../remoteBoards.ts');
  it('an Unranked game saves and uploads no boards (R-UNRANKED-08): the store gates both on recordsBoards', () => {
    expect(store).toContain('const recording = recordsBoards(next);');
    expect(store).toContain('const fresh = !recording ? [] : lobbyBoards ? saveCapturedBoards(lobbyBoards, setId, author) : saveRunBoards(replay, author, next.cosmetics);');
    // No upload path runs while not recording: the gate sits ahead of both sendBoards calls.
    const gate = store.indexOf('if (!recording) {');
    expect(gate).toBeGreaterThan(-1);
    expect(store.indexOf('sendBoards(done, carried);')).toBeGreaterThan(gate);
    expect(store.indexOf('} else sendBoards(strengthScores, carriedAtCap);')).toBeGreaterThan(gate);
  });
  it('boards, Career and telemetry name the queue', () => {
    expect(store).toContain('const queue = lobbyQueueOf(next);');
    expect(store).toMatch(/uploadBoards\([\s\S]*\.\.\.\(queue \? \{ queue \} : \{\}\)/);
    expect(store).toMatch(/uploadRunHistory\(\{[^\n]*\.\.\.\(queue \? \{ queue \} : \{\}\)/);
    expect(store).toContain('const telemetry = { ...base, ...(queue ? { queue } : {}),');
    expect(remote).toContain("...(opts?.queue ? { queue: opts.queue } : {})");
    expect(remote).toContain("...(entry.queue === 'ranked' || entry.queue === 'unranked' ? { queue: entry.queue } : {})");
    expect(remote).toContain('...(t.queue ? { queue: t.queue } : {})');
  });
  it('an Unranked pick is seated like Ranked (the medal band) and never mints a ranked id', () => {
    expect(store).toContain("createLobbyRun(seed, heroId, {}, 'lobby', undefined, undefined, ratedSeatOptions(s.profile), { trialId: trial.id })");
    expect(store).toContain('if (mode === \'lobby\' && !stage && !trial) run.runId');
  });
});
