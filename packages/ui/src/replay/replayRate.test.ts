/** 0.25x replays (owner 2026-12-17, R-REPLAY-SPEED-01): the menu slows the fight and its effects, not only the Shop. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createRun, shopFrameOf, type ReplayV2 } from '@game/sim';
import { endReplay, setReplaySpeed, startReplay } from './replayPlayer';
import { fxSlowRate, replayFightSpeed, REPLAY_SPEEDS } from './replayRate';
import { useGame } from '../store';

const replay = (): ReplayV2 => {
  const run = createRun(7, 'brackus');
  return {
    version: 2, seed: 7, heroId: 'brackus', mode: 'lobby', author: 'brackus', patch: 'test',
    frames: [shopFrameOf(run, 'turnStart', 0), shopFrameOf(run, 'turnStart', 4000)],
    result: { placement: 1, record: { wins: 0, losses: 0, draws: 0 }, finalBoard: null },
  } as unknown as ReplayV2;
};
afterEach(() => endReplay());

describe('replay speed (R-REPLAY-SPEED-01)', () => {
  it('offers 0.25x and the player accepts every speed on the menu', () => {
    expect(REPLAY_SPEEDS[0]).toBe(0.25);
    startReplay(replay());
    for (const sp of REPLAY_SPEEDS) { setReplaySpeed(sp); expect(useGame.getState().replaySession?.speed).toBe(sp); }
  });
  it('slows effects below 1x, leaves them as authored above it, and lets go when the replay closes', () => {
    startReplay(replay());
    expect(fxSlowRate()).toBe(1);
    setReplaySpeed(0.25); expect(fxSlowRate()).toBe(0.25);
    setReplaySpeed(3); expect(fxSlowRate()).toBe(1);
    setReplaySpeed(0.5); endReplay(); expect(fxSlowRate()).toBe(1);
  });
  it('a fight runs at the viewer setting times the menu, capped at 5x', () => {
    expect(replayFightSpeed(1, 0.25)).toBe(0.25);
    expect(replayFightSpeed(2, 0.25)).toBe(0.5);
    expect(replayFightSpeed(1.6, 1)).toBe(1.6);
    expect(replayFightSpeed(3, 3)).toBe(5);
  });
  it('the arena reads that speed, and a slowed fight never ramps up', () => {
    const src = readFileSync(join(__dirname, '..', 'Recruit.tsx'), 'utf8');
    expect(src).toContain("replayFightSpeed(run.mode === 'tutorial' ? 1 : rawCombatSpeed, replayRate)");
    expect(src).toContain('combatRampUp && replayRate >= 1');
  });
});
