/**
 * THE LOBBY INSPECTOR's listing fields (R-VERSUS-LOBBY-INSPECTOR-01): a room's summary carries the host's account and who
 * sits where, lean (seat, account, name, profile picture), the stands only counted.
 */
import { describe, expect, it } from 'vitest';
import { engineContentRevision, VERSUS_PROTOCOL } from '@game/sim/versus/server';
import { newRoomState, RoomCore, summarySeats } from '../src/core/roomCore';

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const ROOM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const T0 = Date.UTC(2026, 11, 4, 12, 0, 0);

const deps = () => {
  let s = 7;
  let u = 0;
  return { random31: () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff), uuid: () => `bbbbbbbb-bbbb-4bbb-8bbb-${String(++u).padStart(12, '0')}` };
};

describe('the room summary seats', () => {
  it('lists the host account and the seated players in seat order, never the stands', async () => {
    const core = new RoomCore(newRoomState({ id: ROOM, name: 'Test', hostUserId: U1, displayName: 'One', profile: { avatar: 'hero:juniper', cosmetics: { big: 'x'.repeat(500) } }, setId: 'set1', contentRevision: engineContentRevision(), protocol: VERSUS_PROTOCOL }, T0), deps());
    core.connect(U1, T0);
    core.connect(U2, T0);
    await core.op(U2, 'join', { as: 'player', display: 'Two', profile: {}, content: engineContentRevision(), protocol: VERSUS_PROTOCOL }, T0);
    const s = core.summary() as { hostUserId: string; seats: unknown[]; players: number };
    expect(s.hostUserId).toBe(U1);
    expect(s.seats).toEqual([
      { seat: 'p1', userId: U1, name: 'One', avatar: 'hero:juniper' },
      { seat: 'p2', userId: U2, name: 'Two', avatar: null },
    ]);
    expect(s.seats.length).toBe(s.players);
    // Lean: the cosmetics snapshot never rides the listing.
    expect(JSON.stringify(s.seats)).not.toContain('cosmetics');
  });

  it('skips spectators and sorts by seat', () => {
    const seats = summarySeats([
      { userId: 'c', role: 'p3', displayName: 'C', profile: {} },
      { userId: 'w', role: 'spectator', displayName: 'W', profile: {} },
      { userId: 'a', role: 'p1', displayName: 'A', profile: { avatar: 7 } },
    ]);
    expect(seats.map((x) => x.seat)).toEqual(['p1', 'p3']);
    expect(seats[0]!.avatar).toBeNull();
  });
});
