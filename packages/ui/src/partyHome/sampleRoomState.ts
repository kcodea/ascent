/**
 * THE SAMPLE ROOM's state (DEV only; see sampleRoom.ts). Kept apart from the store-facing `home*` calls so this file imports
 * no game store: the room's states can be tested without loading the whole client (that import cost 3 to 7 s inside a test
 * body and timed the suite out under load).
 */
import { create } from 'zustand';
import type { VersusModifierId, VersusRoomOptions } from '@game/sim';
import type { VersusMember, VersusRole, VersusRoom, VersusRoomSeatSummary, VersusRoomSummary } from '../versus/versusRemote';
import { roomModeLabel, roomModeOf, type VersusRoomMode } from './pages/versusPh';
import { sampleHeroes } from './sample';

export const SAMPLE_ME = 'sample-me';

interface SampleInput { mode: VersusRoomMode; modifier: VersusModifierId | null; view: 'host' | 'guest'; myRole: VersusRole | null; status: VersusRoom['status']; left: boolean }
interface SampleState extends SampleInput { room: VersusRoom | null }

function build(s: SampleInput): VersusRoom | null {
  if (s.left) return null;
  const heroes = sampleHeroes();
  const mk = (userId: string, role: VersusRole, displayName: string, i: number): VersusMember => ({
    userId, role, displayName, profile: userId === SAMPLE_ME ? {} : { avatar: `hero:${heroes[i % heroes.length]}` }, lastSeenAt: '',
  });
  const host = s.view === 'host' ? SAMPLE_ME : 'sample-1'; // (the sample friends' ids, so the friends list says In this room)
  const guest = s.view === 'guest' ? SAMPLE_ME : 'sample-2';
  const members: VersusMember[] = [mk(host, 'p1', host === SAMPLE_ME ? 'Player' : 'Mike', 0), mk(guest, 'p2', guest === SAMPLE_ME ? 'Player' : 'Brisbane', 1)];
  if (s.mode !== 'duel') members.push(mk('sample-3', 'p3', 'Coran', 2));
  members.push(mk('sample-4', 'spectator', 'Tamby', 3), mk('sample-watch-2', 'spectator', 'Rowan', 4));
  if (s.myRole) for (const m of members) if (m.userId === SAMPLE_ME) m.role = s.myRole;
  return {
    id: 'sample-room', name: `Sample ${roomModeLabel(s.mode)}`, host_user_id: host, status: s.status, set_id: '', content_revision: '', protocol: 0, revision: 0, gate_deadline: null,
    p1_gate: false, p2_gate: false, current_match_id: null, options: { v: 1, mode: s.mode, modifiers: s.modifier ? [s.modifier] : [] } as VersusRoomOptions, members,
  } as VersusRoom;
}

const FIRST: SampleInput = { mode: 'duel', modifier: null, view: 'host', myRole: null, status: 'open', left: false };
export const useSampleRoom = create<SampleState>(() => ({ ...FIRST, room: build(FIRST) }));
export const patchSampleRoom = (p: Partial<SampleInput>): void => useSampleRoom.setState((s) => { const n = { ...s, ...p }; return { ...n, room: build(n) }; });

export const sampleToggleView = (): void => patchSampleRoom({ view: useSampleRoom.getState().view === 'host' ? 'guest' : 'host', myRole: null, status: 'open' });
/** Host the sample again after leaving it (START with no room). */
export const sampleHost = (mode: VersusRoomMode, modifier: VersusModifierId | null): void => patchSampleRoom({ mode, modifier, left: false, view: 'host', myRole: null, status: 'open' });
/** Join a sample Open rooms row: its mode, in the stands. */
export const sampleJoin = (r: VersusRoomSummary): void => patchSampleRoom({ mode: roomModeOf(r.options), modifier: null, left: false, view: 'guest', myRole: 'spectator', status: 'open' });

/** The sample Open rooms list: who sits where for the Lobby Inspector (the sample friends' ids, so Friends fills), and one
 *  room without seat data, as an older Worker lists it. */
export function sampleRooms(): VersusRoomSummary[] {
  const heroes = sampleHeroes();
  const seat = (s: VersusRoomSeatSummary['seat'], n: number, name: string): VersusRoomSeatSummary => ({ seat: s, userId: `sample-${n}`, name, avatar: `hero:${heroes[(n - 1) % heroes.length]}` });
  const row = (id: string, name: string, mode: VersusRoomMode, maxPlayers: number, status: VersusRoom['status'], spectators: number, seats: VersusRoomSeatSummary[] | null, hostName = seats?.[0]?.name ?? 'Player', players = seats?.length ?? 1): VersusRoomSummary => ({
    id, name, status, setId: '', contentRevision: '', protocol: 0, createdAt: '', currentMatchId: null, hostName,
    hostProfile: { avatar: seats?.[0]?.avatar ?? `hero:${heroes[5]}` }, players, spectators, maxPlayers, options: { v: 1, mode, modifiers: [] } as VersusRoomOptions,
    ...(seats ? { hostUserId: seats[0]?.userId ?? null, seats } : {}),
  });
  return [
    row('s3', "Coran's Duos", 'duos', 4, 'open', 2, [seat('p1', 3, 'Coran'), seat('p2', 7, 'Orrin'), seat('p3', 8, 'Kestrel')]),
    row('s1', "Mike's arena", 'duel', 2, 'open', 0, [seat('p1', 1, 'Mike')]),
    row('s2', 'Friday brawl', 'group', 4, 'open', 1, [seat('p1', 9, 'Juniper'), seat('p2', 10, 'Vex'), seat('p3', 11, 'Rowan')]),
    row('s5', 'Quick duel', 'duel', 2, 'open', 0, null, 'Fibbsy'),
    row('s4', 'Finals', 'duel', 2, 'in_game', 6, [seat('p1', 4, 'Tamby'), seat('p2', 12, 'Ashborn')]),
  ];
}
