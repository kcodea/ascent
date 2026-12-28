import { describe, it } from 'vitest';
import { runSelfPlayLobby } from './selfPlayLobby';
import { checkLobby, greedy, identity, manifest } from './selfPlayLobbyTestKit';
import { NOOP_RECORDER } from './types';

describe('B1 — the eight-seat self-play lobby', () => {
  it('set2: the same, on the live set', () => {
    const rec = runSelfPlayLobby(manifest('set2'), 2, greedy, NOOP_RECORDER, identity);
    checkLobby(rec);
  });
});
