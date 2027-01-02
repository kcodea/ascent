// @vitest-environment jsdom
/**
 * VERSUS ROOM: DRAG A CARD TO A SEAT (owner 2026-10-17, R-VERSUS-DRAG-SEAT-01: "the player should drag their card to a slot
 * to take it, and drag their card from a slot up to 'sell it' to go to the spectate"). The rules of the drag and the store's
 * optimistic seat move; the drag on the real screen is pinned in partyHome/versusRoomOnHome.test.tsx.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });
vi.mock('../remoteBoards', async (orig) => {
  const real = await orig<typeof import('../remoteBoards')>();
  const query = () => { const q = { select: () => q, in: () => q, eq: () => q, or: () => q, limit: () => Promise.resolve({ data: [], error: null }) }; return q; };
  return { ...real, supabaseClient: () => ({ rpc: () => Promise.resolve({ data: [], error: null }), from: () => query() }) };
});

const { setIdentity } = await import('../identity');
const { takeSeat, useVersus } = await import('./versusStore');
const { VersusError, versusRemote } = await import('./versusRemote');
const { canDragSeatCard, roomWithSeatMove, seatDropOf, seatZoneAt, sellLineOf } = await import('./seatDrag');
type Room = import('./versusRemote').VersusRoom;
type Role = import('./versusRemote').VersusRole;

const member = (userId: string, role: Role) => ({ userId, role, displayName: userId, profile: {}, lastSeenAt: '' });
const roomOf = (members: ReturnType<typeof member>[], status: Room['status'] = 'open'): Room =>
  ({ id: 'r', name: 'Room', host_user_id: 'host', status, members, current_match_id: null } as unknown as Room);

beforeEach(() => { setIdentity({ userId: 'me' } as never); });
afterEach(() => {
  vi.restoreAllMocks();
  useVersus.setState({ room: null, seatMove: null, error: null, screen: 'browser' } as never);
  setIdentity(null);
});

const shownRole = (): Role | undefined => roomWithSeatMove(useVersus.getState().room, useVersus.getState().seatMove, 'me')?.members.find((m) => m.userId === 'me')?.role;

describe('the rules of the drag (pure)', () => {
  const geo = { seats: [{ role: 'p1' as const, box: { left: 100, top: 40, right: 300, bottom: 340 } }, { role: 'p2' as const, box: { left: 600, top: 40, right: 800, bottom: 340 } }], sellTop: 130, bench: { left: 250, top: 500, right: 650, bottom: 700 } };

  it('only my own card drags, and only while the room is open', () => {
    const r = roomOf([member('me', 'spectator'), member('you', 'spectator')]);
    expect(canDragSeatCard(r, 'me', 'me')).toBe(true);
    expect(canDragSeatCard(r, 'me', 'you')).toBe(false);
    expect(canDragSeatCard(roomOf(r.members, 'in_game'), 'me', 'me')).toBe(false);
    expect(canDragSeatCard(roomOf(r.members, 'sealed'), 'me', 'me')).toBe(false);
  });

  it('an open seat takes the card, an occupied one refuses it, empty air cancels', () => {
    const r = roomOf([member('me', 'spectator'), member('you', 'p2')]);
    expect(seatDropOf(seatZoneAt('spectator', 200, 200, geo), r, 'me')).toEqual({ kind: 'take', role: 'p1' });
    expect(seatDropOf(seatZoneAt('spectator', 700, 200, geo), r, 'me')).toEqual({ kind: 'reject' });
    expect(seatDropOf(seatZoneAt('spectator', 450, 420, geo), r, 'me')).toEqual({ kind: 'cancel' });
    // A spectator's card in the sell band is nothing (it is already in the stands).
    expect(seatZoneAt('spectator', 450, 20, geo)).toBeNull();
  });

  it('a seated card goes to the stands above the sell line or on the hand; its own seat is not a target', () => {
    const r = roomOf([member('me', 'p1')]);
    expect(seatDropOf(seatZoneAt('p1', 450, 60, geo), r, 'me')).toEqual({ kind: 'take', role: 'spectator' });
    expect(seatDropOf(seatZoneAt('p1', 400, 600, geo), r, 'me')).toEqual({ kind: 'take', role: 'spectator' });
    expect(seatZoneAt('p1', 200, 300, geo)).toBeNull();
    // ...and onto the other OPEN seat it switches seats (the same take-seat RPC).
    expect(seatDropOf(seatZoneAt('p1', 700, 300, geo), r, 'me')).toEqual({ kind: 'take', role: 'p2' });
    // The sell line never starts under the grab point.
    expect(sellLineOf({ left: 0, top: 40, right: 200, bottom: 340 }, 60)).toBeLessThan(60);
  });
});

describe('taking a seat (R-VERSUS-DRAG-SEAT-01)', () => {
  it('the move is optimistic and rolls back when the server refuses (someone took the seat first)', async () => {
    let refuse!: (e: unknown) => void;
    vi.spyOn(versusRemote, 'takeSeat').mockImplementation(() => new Promise((_, rej) => { refuse = rej; }));
    vi.spyOn(versusRemote, 'room').mockResolvedValue(roomOf([member('me', 'spectator'), member('fast', 'p1')]));
    useVersus.setState({ screen: 'room', room: roomOf([member('me', 'spectator')]), seatMove: null } as never);
    const done = takeSeat('p1');
    expect(shownRole()).toBe('p1'); // before the server answers
    refuse(new VersusError('seat_taken'));
    await done;
    expect(shownRole()).toBe('spectator');
    expect(useVersus.getState().error).toBe('That seat was just taken.');
  });

  it('one seat move at a time: a second request while the first is in flight is ignored', async () => {
    const call = vi.spyOn(versusRemote, 'takeSeat').mockImplementation(() => new Promise(() => undefined));
    useVersus.setState({ screen: 'room', room: roomOf([member('me', 'spectator')]), seatMove: null } as never);
    void takeSeat('p1');
    expect(await takeSeat('p2')).toBe(false);
    expect(call).toHaveBeenCalledTimes(1);
  });
});
