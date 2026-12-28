import { describe, expect, it } from 'vitest';
import { runSelfPlayLobby } from './selfPlayLobby';
import { greedy, identity, manifest } from './selfPlayLobbyTestKit';
import { NOOP_RECORDER } from './types';

describe('B1 — the eight-seat self-play lobby', () => {
  it('is deterministic: two runs of one seed produce identical records', () => {
    const one = runSelfPlayLobby(manifest('set2'), 5, greedy, NOOP_RECORDER, identity);
    const two = runSelfPlayLobby(manifest('set2'), 5, greedy, NOOP_RECORDER, identity);
    expect(JSON.stringify(two)).toBe(JSON.stringify(one));
    // …and a different seed is a different lobby.
    const other = runSelfPlayLobby(manifest('set2'), 6, greedy, NOOP_RECORDER, identity);
    expect(JSON.stringify(other)).not.toBe(JSON.stringify(one));
  });
});
