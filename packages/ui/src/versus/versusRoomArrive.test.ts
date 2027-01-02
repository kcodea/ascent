// @vitest-environment jsdom
/** EVERYONE ARRIVES IN THE STANDS (R-VERSUS-ROOM-HAND-01), against the real store with the network faked. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

const { setIdentity } = await import('../identity');
const { createRoom, joinRoom, useVersus } = await import('./versusStore');
const { VersusError, versusRemote } = await import('./versusRemote');
type Room = import('./versusRemote').VersusRoom;
type Role = import('./versusRemote').VersusRole;

const roomOf = (role: Role): Room =>
  ({ id: 'r', name: 'Room', host_user_id: 'host', status: 'open', members: [{ userId: 'me', role, displayName: 'me', profile: {}, lastSeenAt: '' }], current_match_id: null } as unknown as Room);
const joined = (role: Role) => ({ ...roomOf(role), serverNow: new Date().toISOString() }) as never;

beforeEach(() => { setIdentity({ userId: 'me' } as never); });
afterEach(() => {
  vi.restoreAllMocks();
  useVersus.setState({ room: null, seatMove: null, error: null, screen: 'browser' } as never);
  setIdentity(null);
});

describe('everyone arrives in the stands (R-VERSUS-ROOM-HAND-01)', () => {
  it('creating a room steps the creator down to the stands before the room shows', async () => {
    vi.spyOn(versusRemote, 'createRoom').mockResolvedValue(joined('p1'));
    const take = vi.spyOn(versusRemote, 'takeSeat').mockResolvedValue(roomOf('spectator'));
    vi.spyOn(versusRemote, 'listRooms').mockResolvedValue([]);
    await createRoom('Room');
    expect(take).toHaveBeenCalledWith('r', 'spectator');
    expect(useVersus.getState().room?.members.find((m) => m.userId === 'me')?.role).toBe('spectator');
  });

  it('a join is a spectator join; only full stands fall back to a free seat', async () => {
    const join = vi.spyOn(versusRemote, 'joinRoom').mockResolvedValue(joined('spectator'));
    await joinRoom('r', 'player');
    expect(join.mock.calls.map((c) => c[1])).toEqual(['spectator']);
    join.mockReset();
    join.mockRejectedValueOnce(new VersusError('spectators_full')).mockResolvedValue(joined('p2'));
    await joinRoom('r', 'player');
    expect(join.mock.calls.map((c) => c[1])).toEqual(['spectator', 'player']);
  });
});
