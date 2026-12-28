import { describe, expect, it } from 'vitest';
import { pilotFor } from './pilots';
import { identity, selfPlayManifest } from './scoutContextTestKit';
import { runSelfPlayLobby } from './selfPlayLobby';
import { NOOP_RECORDER } from './types';

describe('the self-play lobby scouts strictly past information', () => {
  it('a pilot without scouting still gets the legacy context shape', () => {
    const rec = runSelfPlayLobby(selfPlayManifest, 4, () => pilotFor('greedy'), NOOP_RECORDER, identity);
    expect(rec.failure).toBeUndefined();
  });
});
