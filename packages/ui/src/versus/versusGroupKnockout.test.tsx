// @vitest-environment jsdom
/**
 * KNOCKED OUT OF A GROUP GAME (owner 2026-10-24; R-VERSUS-GROUP-06): the watch screen. The group room itself and its options
 * are pinned on the party home (partyHome/versusRoomOnHome.test.tsx).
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

const { mount } = await import('../renderedText.mount');
const { setIdentity } = await import('../identity');
const { sfx } = await import('../sfx');
const { useVersus } = await import('./versusStore');
const { SpectatorBar } = await import('./SpectatorBar');
const { useSpectate } = await import('./spectate');
const { projectGroupMatch } = await import('./versusGroupView');
type Room = import('./versusRemote').VersusRoom;
type Role = import('./versusRemote').VersusRole;

const member = (userId: string, role: Role) => ({ userId, role, displayName: userId, profile: {}, lastSeenAt: '' });
const GROUP = { v: 1 as const, mode: 'group' as const, modifiers: [] };
const roomOf = (members: ReturnType<typeof member>[], over: Partial<Room> = {}): Room =>
  ({ id: 'r', name: 'Room', host_user_id: 'host', status: 'open', members, current_match_id: null, options: GROUP, options_rev: 1, ...over } as unknown as Room);

beforeEach(() => {
  (Element.prototype as { animate?: unknown }).animate = function () { return { finish() {}, cancel() {} }; };
  for (const k of ['deny', 'play', 'sell', 'cardTouch', 'pulse', 'gate', 'tick'] as const) vi.spyOn(sfx, k).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  useVersus.setState({ room: null, seatMove: null, error: null, screen: 'browser', optionsNotice: null } as never);
  setIdentity(null);
});

const press = (el: Element | null | undefined): void => { act(() => { el?.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); };

describe('Knocked out into the stands (R-VERSUS-GROUP-06)', () => {
  it('the watch screen shows my placement as I arrive, and the fight picker lists the players still in', () => {
    setIdentity({ userId: 'u2' } as never);
    const seat = (s: 'p1' | 'p2' | 'p3', over: Record<string, unknown> = {}) => ({ seat: s, userId: `u${s.slice(1)}`, name: s.toUpperCase(), hearts: 7, hero: 'warden', locked: false, ready: false, intro: true, auto: false, missed: 0, eliminatedRound: null, outReason: null, placement: null, ...over });
    const raw = {
      id: 'm', room_id: 'r', seed: 1, set_id: 'set3', content_revision: 'x', protocol: 1, options: GROUP, phase: 'shop', revision: 5, round: 4, seat_count: 3,
      heroes_revealed: true, hero_deadline: null, shop_starts_at: null, shop_deadline: null, intro_deadline: null, combat_deadline: null, paused_seat: null,
      paused_at: null, pause_grace_until: null, resume_at: null, winner_seat: null, end_reason: null, completed_at: null,
      seats: [seat('p1'), seat('p2', { eliminatedRound: 3, outReason: 'hearts', hearts: 0, placement: 3 }), seat('p3')],
    };
    useVersus.setState({ match: projectGroupMatch(raw as never, null), room: roomOf([member('u2', 'spectator')]), knockout: { matchId: 'm', placement: 3, of: 3 } } as never);
    useSpectate.setState({ active: true, seat: 'p1' });
    const ui = mount(<SpectatorBar />);
    try {
      expect(ui.container.querySelector('.lvend .endplace-num')?.textContent).toBe('3RD');
      const plates = [...ui.container.querySelectorAll('.vswatchbar .vswatchchip')];
      expect(plates).toHaveLength(3);
      expect(plates.filter((p) => p.classList.contains('out'))).toHaveLength(1);
      expect(ui.container.querySelector('.vswatchchip-vs')?.textContent).toBe('vs P3');
      press(ui.container.querySelector('.lvend button'));
      expect(ui.container.querySelector('.lvend')).toBeNull();
    } finally { ui.unmount(); useSpectate.setState({ active: false }); useVersus.setState({ match: null, knockout: null } as never); }
  });
});
