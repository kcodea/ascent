import { describe, expect, it } from 'vitest';
import { autoplayRun } from '../snapshot';
import { createRunLobby, driverFor, playerOpponent, settleRunLobbyRound, warmLobbySeatStep } from './runLobby';
import { lobbySeatRecordings } from './savedSeats';
import { buildRecording, builtRecording, recordedSeat, recordRun } from './seats';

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

  it('the opening Shop plays a half-built seat only as far as round 1, with the finished recording\'s board', () => {
    for (let i = 0; i < 10; i++) buildRecording(7301, 'warden', undefined, () => false);
    expect(builtRecording(7301, 'warden')).toBeNull();
    const early = recordRun(7301, 'warden').prepare(1);
    expect(builtRecording(7301, 'warden'), 'not the whole recording').toBeNull();
    while (!buildRecording(7301, 'warden', undefined, () => false)); // the slices carry on from there
    expect(builtRecording(7301, 'warden')).toEqual(autoplayRun(7301, 'warden'));
    expect(early).toEqual(recordRun(7301, 'warden').prepare(1));
    expect(early?.minions.length).toBeGreaterThan(0);
  });

  // R-PERF-SHOP-OPEN-01: the board asked for early is the board of the finished recording, every round and past its end.
  it('asked round by round, a seat fields exactly what its finished recording fields', () => {
    for (const [seed, hero] of [[7401, 'mimic'], [7402, 'warden'], [7403, 'soren']] as const) {
      const live = recordRun(seed, hero);
      const early = Array.from({ length: 24 }, (_, i) => live.prepare(i + 1));
      const whole = recordedSeat('x', autoplayRun(seed, hero));
      expect(early, hero).toEqual(Array.from({ length: 24 }, (_, i) => whole.prepare(i + 1)));
    }
  });

  it('seating a table and naming the first opponent builds no whole recording', () => {
    const lobby = createRunLobby(515151, 'warden', {}, 'set1');
    const hybrids = lobby.seats.filter((s) => s.kind === 'hybrid');
    expect(hybrids.length).toBeGreaterThan(0);
    expect(playerOpponent(lobby)?.board.minions.length).toBeGreaterThan(0);
    for (const s of hybrids) expect(builtRecording(s.seed, s.heroId, s.setId), s.heroId).toBeNull();
  });

  // R-LOBBY-SERVE-01: a save holds the whole recording of every opponent that has fought, however fast the Shop was.
  it('a round that is fought finishes every recording, so the save holds them all', () => {
    const lobby = createRunLobby(616161, 'warden', {}, 'set1');
    const seated = lobby.seats.filter((s) => s.kind === 'hybrid').length;
    expect(playerOpponent(lobby)).not.toBeNull();
    expect(lobbySeatRecordings(lobby).hybrids).toHaveLength(0);
    settleRunLobbyRound(lobby, { result: 'draw', playerDamage: 0, enemyDamage: 0 } as never);
    expect(lobbySeatRecordings(lobby).hybrids).toHaveLength(seated);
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
