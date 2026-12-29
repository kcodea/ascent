import { describe, expect, it } from 'vitest';
import { autoplayRun } from '../snapshot';
import { createRunLobby, driverFor, warmLobbySeatStep } from './runLobby';
import { buildRecording, builtRecording, recordRun } from './seats';

/** R-PERF-SEAT-SLICES-01: a generated opponent is built a few ms at a time, and its boards do not depend on the cuts. */
describe('generated seats are built in slices', () => {
  it('one action a call gives exactly the recording built in one go', () => {
    for (const [seed, hero] of [[7101, 'mimic'], [7102, 'warden'], [7103, 'soren']] as const) {
      let calls = 1;
      while (!buildRecording(seed, hero, undefined, () => false)) calls++;
      expect(calls, `${hero} took many short slices`).toBeGreaterThan(20);
      expect(builtRecording(seed, hero)).toEqual(autoplayRun(seed, hero));
    }
  });

  it('two half-built recordings do not disturb each other', () => {
    let a = false; let b = false;
    while (!a || !b) {
      a ||= buildRecording(7201, 'mimic', undefined, () => false);
      b ||= buildRecording(7202, 'mimic', undefined, () => false);
    }
    expect(builtRecording(7201, 'mimic')).toEqual(autoplayRun(7201, 'mimic'));
    expect(builtRecording(7202, 'mimic')).toEqual(autoplayRun(7202, 'mimic'));
  });

  it('a round that needs a half-built seat finishes it on the spot', () => {
    for (let i = 0; i < 10; i++) buildRecording(7301, 'warden', undefined, () => false);
    expect(builtRecording(7301, 'warden')).toBeNull();
    expect(recordRun(7301, 'warden').prepare(3)?.minions).toEqual(recordRun(7301, 'warden').prepare(3)?.minions);
    expect(builtRecording(7301, 'warden')).toEqual(autoplayRun(7301, 'warden'));
  });

  it('warming a whole lobby in slices leaves every seat ready', () => {
    const lobby = createRunLobby(424242, 'warden', {}, 'set1');
    let slices = 0;
    for (let i = 1; i < lobby.seats.length; i++) while (!warmLobbySeatStep(lobby, i, () => false)) slices++;
    expect(slices).toBeGreaterThan(100);
    for (const s of lobby.seats) if (s.kind === 'hybrid') {
      expect(builtRecording(s.seed, s.heroId, s.setId)).not.toBeNull();
      expect(driverFor(s, lobby.setId)!.prepare(1)).not.toBeNull();
    }
  });
});
