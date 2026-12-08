// @vitest-environment jsdom
/**
 * THE VERSUS RESUME MARKER (desktop launcher: a Versus match waiting to be resumed lets the player enter before an
 * update install, decided before Enter and before any network). The store keeps one small note while this client holds a
 * player seat in a running match; `hasResumableVersusMatch` reads it after a reload.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { RESUME_MARKER_KEY, RESUME_MARKER_MAX_AGE_MS, clearResumeMarker, freshResumeMarker, resetResumeMarkerForTests, writeResumeMarker } from './resumeMarker';
import { hasResumableVersusMatch, leaveRoom, resumeVersusMatch, useVersus } from './versusStore';
import { versusRemote, type VersusMatch, type VersusRoom } from './versusRemote';
import { setIdentity } from '../identity';
import { markConceded, resetConcededCache } from './concededMatches';

type Room = NonNullable<ReturnType<typeof useVersus.getState>['room']>;
const room = (o: Partial<VersusRoom> = {}): Room => ({
  id: 'r1', status: 'in_game', current_match_id: 'm1',
  members: [{ userId: 'me', role: 'p1' }, { userId: 'them', role: 'p2' }],
  ...o,
}) as unknown as Room;
const marker = (): string | null => localStorage.getItem(RESUME_MARKER_KEY);

beforeAll(() => {
  vi.stubGlobal('fetch', () => new Promise(() => { /* never: no network in these tests */ }));
});

beforeEach(() => {
  localStorage.clear();
  resetConcededCache();
  resetResumeMarkerForTests();
  setIdentity({ userId: 'me', displayName: 'Me', anonymous: false } as unknown as Parameters<typeof setIdentity>[0]);
});
afterEach(() => {
  vi.restoreAllMocks();
  useVersus.setState({ room: null, match: null });
  setIdentity(null);
  localStorage.clear();
});

describe('the store writes the marker', () => {
  it('while I hold a player seat in an in-game room', () => {
    useVersus.setState({ room: room() });
    const v = JSON.parse(marker() ?? 'null') as { at: number } | null;
    expect(typeof v?.at).toBe('number');
    expect(Math.abs(Date.now() - v!.at)).toBeLessThan(5000);
  });

  it('not for a spectator, nor for a room still in its lobby', () => {
    useVersus.setState({ room: room({ members: [{ userId: 'me', role: 'spectator' }] as VersusRoom['members'] }) });
    expect(marker()).toBeNull();
    useVersus.setState({ room: room({ status: 'open' }) });
    expect(marker()).toBeNull();
  });

  it('is cleared when I leave the room', async () => {
    useVersus.setState({ room: room() });
    expect(marker()).not.toBeNull();
    vi.spyOn(versusRemote, 'leaveRoom').mockResolvedValue({ left: true } as never);
    vi.spyOn(versusRemote, 'listRooms').mockResolvedValue([] as never);
    await leaveRoom();
    expect(marker()).toBeNull();
  });

  it('is cleared when the match completes', () => {
    useVersus.setState({ room: room() });
    expect(marker()).not.toBeNull();
    useVersus.setState({ match: { id: 'm1', phase: 'complete' } as unknown as VersusMatch });
    expect(marker()).toBeNull();
  });

  it('is cleared for a match I conceded here', () => {
    useVersus.setState({ room: room() });
    markConceded('m1');
    useVersus.setState({ room: room({ revision: 2 }) });
    expect(marker()).toBeNull();
  });

  it('is cleared when the boot resume finds no room', async () => {
    localStorage.setItem(RESUME_MARKER_KEY, JSON.stringify({ at: Date.now() }));
    vi.spyOn(versusRemote, 'myRoomId').mockResolvedValue(null);
    await resumeVersusMatch();
    expect(marker()).toBeNull();
  });

  it('is kept when the boot resume cannot reach the server', async () => {
    localStorage.setItem(RESUME_MARKER_KEY, JSON.stringify({ at: Date.now() }));
    vi.spyOn(versusRemote, 'myRoomId').mockRejectedValue(new Error('offline'));
    await resumeVersusMatch();
    expect(marker()).not.toBeNull();
  });
});

describe('hasResumableVersusMatch reads the marker', () => {
  it('true with a fresh marker and no room', () => {
    localStorage.setItem(RESUME_MARKER_KEY, JSON.stringify({ at: Date.now() - 60_000 }));
    expect(hasResumableVersusMatch()).toBe(true);
  });

  it('false with a stale (> 3 h), malformed or absent marker; a bad one is removed', () => {
    expect(hasResumableVersusMatch()).toBe(false);
    localStorage.setItem(RESUME_MARKER_KEY, JSON.stringify({ at: Date.now() - RESUME_MARKER_MAX_AGE_MS - 1000 }));
    expect(hasResumableVersusMatch()).toBe(false);
    expect(marker()).toBeNull();
    for (const bad of ['not json', '{}', '{"at":"x"}', 'null']) {
      localStorage.setItem(RESUME_MARKER_KEY, bad);
      expect(hasResumableVersusMatch()).toBe(false);
    }
  });

  it('a clear skips storage when no marker is known to be there', () => {
    const remove = vi.spyOn(Storage.prototype, 'removeItem');
    clearResumeMarker(); // unknown at start: reaches storage once
    expect(remove).toHaveBeenCalledTimes(1);
    clearResumeMarker();
    useVersus.setState({ room: room({ status: 'open' }) }); // a lobby room clears too, but nothing is there
    expect(remove).toHaveBeenCalledTimes(1);
    writeResumeMarker();
    clearResumeMarker();
    expect(remove).toHaveBeenCalledTimes(2);
    expect(marker()).toBeNull();
  });

  it('storage that throws reads as false and never throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => freshResumeMarker()).not.toThrow();
    expect(hasResumableVersusMatch()).toBe(false);
    // The store keeps working with storage blocked.
    expect(() => useVersus.setState({ room: room() })).not.toThrow();
  });
});
