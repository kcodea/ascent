/**
 * OTHER SPECTATORS' PLATES SHOW THEIR ART (owner report 2026-12-04, R-SPECTATE-PLATE-ART-01: "other spectators arent
 * showing art for some reason, please fix that").
 *
 * The live game's object drops a watcher profile over 2048 characters WHOLE, avatar included, and the client used to
 * send up to 3800 (a full cosmetics set). So anyone with a few skins equipped showed up to everyone else as a bare
 * initial. The profile now always fits the worker's cap, and the avatar always survives.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const big = { frame: 'f_gold', minionSkinByCardId: Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`card_${i}`, `skin_${i}_golden`])) };
let cosmetics: unknown = big;

vi.mock('../store', () => ({
  useGame: { getState: () => ({ playerAvatar: 'av_orangez', playerName: 'Orangez' }) },
  currentRunCosmetics: () => cosmetics,
}));

const { myWatcherIdentity, WATCHER_PROFILE_MAX } = await import('./watchers');

describe('a watcher profile always fits the live object and keeps its avatar', () => {
  it('the client cap is the worker cap', () => {
    const src = readFileSync(resolve(__dirname, '../../../../workers/versus/src/core/liveCore.ts'), 'utf8');
    const m = /JSON\.stringify\(profile\)\.length <= (\d+)/.exec(src);
    expect(m, 'liveCore.watch profile cap').not.toBeNull();
    expect(WATCHER_PROFILE_MAX).toBeLessThanOrEqual(Number(m![1]));
  });

  it('a huge cosmetics set drops its per-minion skins, never the avatar', () => {
    expect(JSON.stringify({ avatar: 'av_orangez', cosmetics: big }).length).toBeGreaterThan(WATCHER_PROFILE_MAX);
    const { profile } = myWatcherIdentity();
    expect(profile.avatar).toBe('av_orangez');
    expect(JSON.stringify(profile).length).toBeLessThanOrEqual(WATCHER_PROFILE_MAX);
    expect((profile.cosmetics as { frame?: string }).frame).toBe('f_gold');
  });

  it('cosmetics too big even without skins go entirely; the avatar stays', () => {
    cosmetics = { frame: 'x'.repeat(3000) };
    const { profile } = myWatcherIdentity();
    expect(profile).toEqual({ avatar: 'av_orangez' });
    cosmetics = big;
  });

  it('a small set rides along whole', () => {
    cosmetics = { frame: 'f_gold' };
    expect(myWatcherIdentity().profile).toEqual({ avatar: 'av_orangez', cosmetics: { frame: 'f_gold' } });
    cosmetics = big;
  });
});
