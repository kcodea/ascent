// @vitest-environment jsdom
/**
 * R-RANKED-DUOS-SPLIT-01 (owner 2026-10-27: "lobby/versus modes need to stay separate from ranked modes ... the duo
 * ranked lobby should just have an invite player option and then start game and a back button to get back to the play
 * screen"; "make the team naming more obvious in lobby"):
 *  - a Ranked Duos party is a state of the party home (START and the team name are pinned in partyHome's tests);
 *  - the Versus room list never holds a party;
 *  - opening Versus while holding an open party leaves the party; Duo + Play while holding an open Versus room leaves it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });
vi.mock('../fx/playDef', async (orig) => ({ ...(await orig<typeof import('../fx/playDef')>()), playDef: () => null }));
vi.mock('../remoteBoards', async (orig) => {
  const real = await orig<typeof import('../remoteBoards')>();
  const query = () => { const q = { select: () => q, in: () => q, eq: () => q, or: () => q, limit: () => Promise.resolve({ data: [], error: null }) }; return q; };
  return { ...real, supabaseClient: () => ({ rpc: () => Promise.resolve({ data: [], error: null }), from: () => query() }) };
});
vi.mock('../friends/friendsStore', async (orig) => ({ ...(await orig<typeof import('../friends/friendsStore')>()), friendsAccount: () => true }));

const { setIdentity } = await import('../identity');
const { sfx } = await import('../sfx');
const { enterDuosParty, openVersus, refreshRooms, useVersus } = await import('./versusStore');
const { versusRemote } = await import('./versusRemote');
type Room = import('./versusRemote').VersusRoom;
type Role = import('./versusRemote').VersusRole;

const member = (userId: string, role: Role, displayName = userId) => ({ userId, role, displayName, profile: {}, lastSeenAt: '' });
const RANKED = { v: 1 as const, mode: 'ranked_duos' as const, modifiers: [] };
const DUEL = { v: 1 as const, mode: 'duel' as const, modifiers: [] };
const roomOf = (members: ReturnType<typeof member>[], over: Partial<Room> = {}): Room =>
  ({ id: 'r', name: "Kevin's party", host_user_id: 'kev', status: 'open', members, current_match_id: null, options: RANKED, options_rev: 1, ...over } as unknown as Room);

beforeEach(() => {
  (Element.prototype as { animate?: unknown }).animate = function () { return { finish() {}, cancel() {} }; };
  for (const k of ['deny', 'play', 'sell', 'cardTouch', 'pulse', 'gate', 'tick'] as const) vi.spyOn(sfx, k).mockImplementation(() => undefined);
  vi.spyOn(versusRemote, 'duosTeam').mockResolvedValue(null as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  useVersus.setState({ room: null, rooms: [], seatMove: null, error: null, screen: 'browser', area: 'versus', duosResult: null } as never);
  setIdentity(null);
});

const flush = async (): Promise<void> => { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); };

describe('Versus and Ranked Duos never show in each other\'s menus (R-RANKED-DUOS-SPLIT-01)', () => {
  it('the Versus room list holds Versus rooms only, even when the server sends a party', async () => {
    const summary = (id: string, options: object) => ({ id, name: id, status: 'open', players: 1, maxPlayers: 2, spectators: 0, hostName: 'H', options, createdAt: '' });
    vi.spyOn(versusRemote, 'listRooms').mockResolvedValue([summary('vs-room', DUEL), summary('a-party', RANKED)] as never);
    await refreshRooms();
    expect(useVersus.getState().rooms.map((r) => r.id)).toEqual(['vs-room']);
  });

  it('opening Versus while holding an open party leaves the party first', async () => {
    const leave = vi.spyOn(versusRemote, 'leaveRoom').mockResolvedValue({ left: true });
    vi.spyOn(versusRemote, 'listRooms').mockResolvedValue([]);
    vi.spyOn(versusRemote, 'myRoomId').mockResolvedValue(null);
    setIdentity({ userId: 'kev' } as never);
    useVersus.setState({ room: roomOf([member('kev', 'p1')]), screen: 'room', area: 'duos' } as never);
    act(() => openVersus());
    await flush();
    expect(leave).toHaveBeenCalledWith('r');
    expect(useVersus.getState()).toMatchObject({ room: null, screen: 'browser', area: 'versus' });
  });

  it('Duo + Play while holding an open Versus room leaves it, then opens my party', async () => {
    const leave = vi.spyOn(versusRemote, 'leaveRoom').mockResolvedValue({ left: true });
    vi.spyOn(versusRemote, 'listRooms').mockResolvedValue([]);
    vi.spyOn(versusRemote, 'myRoomId').mockResolvedValue(null);
    vi.spyOn(versusRemote, 'heartbeat' as never).mockResolvedValue(undefined as never);
    const party = roomOf([member('kev', 'p1')], { id: 'p' });
    const create = vi.spyOn(versusRemote, 'createRoom').mockResolvedValue({ ...party, serverNow: new Date().toISOString() } as never);
    setIdentity({ userId: 'kev' } as never);
    useVersus.setState({ room: roomOf([member('kev', 'p1')], { options: DUEL, name: 'Room' }), screen: 'room', area: 'versus' } as never);
    await act(async () => { await enterDuosParty("Kevin's party"); });
    expect(leave).toHaveBeenCalledWith('r');
    expect(create).toHaveBeenCalledWith("Kevin's party", expect.anything(), expect.objectContaining({ mode: 'ranked_duos' }));
    expect(useVersus.getState()).toMatchObject({ screen: 'room', area: 'duos' });
    expect(useVersus.getState().room?.id).toBe('p');
    act(() => { useVersus.setState({ room: null } as never); });
  });
});
