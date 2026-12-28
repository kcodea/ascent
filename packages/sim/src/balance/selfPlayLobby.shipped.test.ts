import { describe, expect, it } from 'vitest';
import { runSelfPlayLobby } from './selfPlayLobby';
import { checkLobby, greedy, identity, manifest } from './selfPlayLobbyTestKit';
import { NOOP_RECORDER } from './types';

describe('B1 — the eight-seat self-play lobby', () => {
  it('`shipped` fight rules run to completion too and are labelled on the record', () => {
    const rec = runSelfPlayLobby(manifest('set2', { fightRules: 'shipped' }), 3, greedy, NOOP_RECORDER, identity);
    checkLobby(rec);
    expect(rec.manifest.fightRules).toBe('shipped');
  });
});
