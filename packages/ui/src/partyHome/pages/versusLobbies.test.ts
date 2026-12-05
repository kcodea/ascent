/**
 * THE LOBBY INSPECTOR's pure half (R-VERSUS-LOBBY-INSPECTOR-01): the Friends / Open seats / In progress grouping, the
 * preview's seats and buttons, and the clean fall-back when the listing has no seat data (an older Worker).
 */
import { describe, expect, it } from 'vitest';
import type { VersusRoomOptions } from '@game/sim';
import type { VersusRoomSeatSummary, VersusRoomSummary } from '../../versus/versusRemote';
import {
  joinSeatLabel, lobbyAction, lobbyCountText, lobbyGroups, lobbySeats, lobbyStatusTag, pickJoinSeat, quickJoinPick,
} from './versusLobbies';

const seat = (s: VersusRoomSeatSummary['seat'], userId: string): VersusRoomSeatSummary => ({ seat: s, userId, name: userId.toUpperCase(), avatar: null });
const room = (id: string, p: Partial<VersusRoomSummary> & { mode?: 'duel' | 'group' | 'duos' } = {}): VersusRoomSummary => {
  const { mode = 'duel', ...rest } = p;
  return {
    id, name: id, status: 'open', setId: 's', contentRevision: 'c', protocol: 1, createdAt: '', currentMatchId: null, hostName: 'Host', hostProfile: null,
    players: 1, spectators: 0, maxPlayers: mode === 'duel' ? 2 : 4, options: { v: 1, mode, modifiers: [] } as VersusRoomOptions, ...rest,
  };
};
const FRIENDS = new Set(['amy']);
const isFriend = (id: string): boolean => FRIENDS.has(id);

describe('the grouping', () => {
  it('puts a friend\x27s lobby first, then open seats (free first), then the running ones', () => {
    const rooms = [
      room('full', { players: 2, hostUserId: 'x', seats: [seat('p1', 'x'), seat('p2', 'y')] }),
      room('live', { status: 'in_game', players: 2, hostUserId: 'z', seats: [seat('p1', 'z'), seat('p2', 'w')] }),
      room('open', { hostUserId: 'q', seats: [seat('p1', 'q')] }),
      room('friendSits', { mode: 'duos', players: 2, hostUserId: 'q2', seats: [seat('p1', 'q2'), seat('p3', 'amy')] }),
      room('friendLive', { status: 'sealed', players: 2, hostUserId: 'amy', seats: [seat('p1', 'amy'), seat('p2', 'b')] }),
    ];
    const g = lobbyGroups(rooms, 'all', isFriend);
    expect(g.map((x) => [x.id, x.rooms.map((r) => r.id)])).toEqual([
      ['friends', ['friendSits', 'friendLive']],
      ['open', ['open', 'full']],
      ['live', ['live']],
    ]);
    expect(g[0]!.label).toBe('Friends');
  });

  it('filters by mode and drops empty groups', () => {
    const rooms = [room('a'), room('b', { mode: 'group' }), room('c', { mode: 'group', status: 'in_game' })];
    expect(lobbyGroups(rooms, 'group', isFriend).map((x) => x.id)).toEqual(['open', 'live']);
    expect(lobbyGroups(rooms, 'duos', isFriend)).toEqual([]);
  });

  it('counts lobbies and open seats', () => {
    expect(lobbyCountText([room('a'), room('b', { mode: 'duos', players: 3 }), room('c', { status: 'in_game', players: 2 })])).toBe('3 lobbies, 2 open seats');
    expect(lobbyCountText([room('a', { players: 2 })])).toBe('1 lobby, 0 open seats');
  });
});

describe('without seat data (an older Worker)', () => {
  const old = room('old', { mode: 'duos', players: 3 }); // no hostUserId, no seats

  it('has no seat map, so the preview shows the host and the count', () => {
    expect(lobbySeats(old)).toBeNull();
  });

  it('never lands in Friends: the group is hidden', () => {
    expect(lobbyGroups([old], 'all', () => true).map((g) => g.id)).toEqual(['open']);
  });

  it('still offers Join, with no seat named', () => {
    expect(lobbyAction(old)).toEqual({ kind: 'join', label: 'Join', seat: null });
    expect(lobbyStatusTag(old)).toEqual({ text: '1 seat left', tone: 'seats' });
  });
});

describe('the preview buttons', () => {
  it('names the team in Duos and the first free seat', () => {
    const r = room('d', { mode: 'duos', players: 3, seats: [seat('p1', 'a'), seat('p2', 'b'), seat('p3', 'c')] });
    expect([...lobbySeats(r)!.entries()].map(([s, m]) => [s, m?.userId ?? null])).toEqual([['p1', 'a'], ['p2', 'b'], ['p3', 'c'], ['p4', null]]);
    expect(lobbyAction(r)).toEqual({ kind: 'join', label: 'Join Team 2', seat: 'p4' });
    expect(joinSeatLabel('duel', 'p2')).toBe('Join');
  });

  it('watches a running or full lobby', () => {
    expect(lobbyAction(room('l', { status: 'in_game', players: 2 })).kind).toBe('watch_live');
    expect(lobbyAction(room('f', { players: 2 })).kind).toBe('watch_open');
    expect(lobbyStatusTag(room('l', { status: 'in_game' })).text).toBe('Live');
    expect(lobbyStatusTag(room('f', { players: 2 })).text).toBe('Full');
  });

  it('takes the wanted seat, else one on its team, else any free one', () => {
    const members = [{ role: 'p1' }, { role: 'p4' }, { role: 'spectator' }];
    expect(pickJoinSeat('duos', members, 'p3')).toBe('p3');
    expect(pickJoinSeat('duos', [...members, { role: 'p3' }], 'p3')).toBe('p2'); // team 2 full: the other team's free seat
    expect(pickJoinSeat('duos', [{ role: 'p1' }, { role: 'p2' }, { role: 'p3' }, { role: 'p4' }], 'p3')).toBeNull();
    expect(pickJoinSeat('duos', [{ role: 'p3' }], 'p3')).toBe('p4');
    expect(pickJoinSeat('duel', [{ role: 'p1' }], null)).toBe('p2');
  });

  it('Quick join picks the first free seat in list order, never my own room', () => {
    const g = lobbyGroups([room('mine'), room('full', { players: 2 }), room('next')], 'all', isFriend);
    expect(quickJoinPick(g, 'mine')?.id).toBe('next');
    expect(quickJoinPick(lobbyGroups([room('full', { players: 2 })], 'all', isFriend))).toBeNull();
  });
});
