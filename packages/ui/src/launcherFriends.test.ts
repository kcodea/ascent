import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LauncherFriends } from './desktop';
import { countFriends, FIRST_READS_MS, REFRESH_MS, SHOWN, startLauncherFriends } from './launcherFriends';

type Status = 'online' | 'in_game' | 'offline';
const friend = (status: Status, i: number, over: Record<string, unknown> = {}) =>
  ({ userId: 'u' + i, author: 'F' + i, discriminator: '1234', avatar: null, favoriteHero: null, frame: null, skin: null, status, lastSeen: null, ...over });
const list = (...statuses: Status[]) => ({ friends: statuses.map((s, i) => friend(s, i)) }) as never;
const noPic = () => null;

describe('countFriends', () => {
  it('a friend in a game is also online', () => {
    expect(countFriends(list('online', 'in_game', 'in_game', 'offline'), noPic)).toMatchObject({ state: 'ok', friends: 4, online: 3, playing: 2 });
    expect(countFriends(list(), noPic)).toEqual({ state: 'ok', friends: 0, online: 0, playing: 0, top: [] });
  });

  it('names the first two friends: online first, then in a game, then offline, with what each is doing', () => {
    const friends = [
      friend('offline', 0), friend('in_game', 1, { mode: 'ranked' }),
      friend('online', 2, { activity: null }), friend('online', 3),
    ];
    const out = countFriends({ friends } as never, (f) => 'assets/' + f.userId + '.webp');
    expect(out).toMatchObject({ top: [
      { name: 'F2', doing: 'Online', status: 'online', picture: 'assets/u2.webp' },
      { name: 'F3', doing: 'Online', status: 'online', picture: 'assets/u3.webp' },
    ] });
    const two = countFriends({ friends: friends.slice(0, 2) } as never, noPic);
    expect(two).toMatchObject({ top: [
      { name: 'F1', doing: 'Playing Ranked', status: 'in_game', picture: null },
      { name: 'F0', doing: 'Offline', status: 'offline', picture: null },
    ] });
    expect(SHOWN).toBe(2);
  });
});

describe('startLauncherFriends', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  function start(over: { signedIn?: () => boolean; read?: () => Promise<never>; entered?: () => boolean } = {}) {
    const sent: LauncherFriends[] = [];
    const read = vi.fn(over.read ?? (() => Promise.resolve(list('online'))));
    const stop = startLauncherFriends({ signedIn: over.signedIn ?? (() => true), read, report: (f) => sent.push(f), entered: over.entered ?? (() => false) });
    return { sent, read, stop };
  }

  it('reads at once, reports the counts, and reports again only when they change', async () => {
    let now = list('online');
    const h = start({ read: () => Promise.resolve(now) });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.sent).toMatchObject([{ state: 'ok', friends: 1, online: 1, playing: 0, top: [{ name: 'F0', status: 'online' }] }]);
    await vi.advanceTimersByTimeAsync(FIRST_READS_MS[2]!);
    expect(h.read).toHaveBeenCalledTimes(3);
    expect(h.sent).toHaveLength(1);
    now = list('in_game', 'offline');
    await vi.advanceTimersByTimeAsync(REFRESH_MS);
    expect(h.sent[1]).toMatchObject({ state: 'ok', friends: 2, online: 1, playing: 1 });
    h.stop();
  });

  it('says "signed out" only after the quick reads are used up, never reading while signed out', async () => {
    const h = start({ signedIn: () => false });
    await vi.advanceTimersByTimeAsync(FIRST_READS_MS[1]!);
    expect(h.sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(FIRST_READS_MS[2]!);
    expect(h.sent).toEqual([{ state: 'signedOut' }]);
    expect(h.read).not.toHaveBeenCalled();
    h.stop();
  });

  it('a failed read keeps the tile as it was and tries again', async () => {
    let fail = true;
    const h = start({ read: () => (fail ? Promise.reject(new Error('offline')) : Promise.resolve(list('online'))) });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.sent).toEqual([]);
    fail = false;
    await vi.advanceTimersByTimeAsync(FIRST_READS_MS[1]!);
    expect(h.sent).toHaveLength(1);
    h.stop();
  });

  it('stops for good once the player has entered, and when stopped', async () => {
    let entered = false;
    const h = start({ entered: () => entered });
    await vi.advanceTimersByTimeAsync(0);
    entered = true;
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 5);
    expect(h.read).toHaveBeenCalledTimes(1);

    const g = start();
    await vi.advanceTimersByTimeAsync(0);
    g.stop();
    await vi.advanceTimersByTimeAsync(REFRESH_MS * 5);
    expect(g.read).toHaveBeenCalledTimes(1);
  });
});
