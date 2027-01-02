// @vitest-environment jsdom
/**
 * A HELD VERSUS ROOM, on the real party home with the real store and the network faked. Pinned:
 *  - THE SEATS: two for a 1v1, four for a Group; the host's Start lights once enough players sit, everyone else waits
 *    (R-VERSUS-GROUP-05);
 *  - THE DRAG (R-VERSUS-DRAG-SEAT-01): my own card dropped on an open seat takes it, with the landing sound; a seat someone
 *    holds refuses it and the card springs back; my seat card dragged up goes to the spectators, with the sell sound; no one
 *    else's card drags;
 *  - THE RULES (R-VERSUS-OPTIONS-01): the host picks the modifier, the server call carries the whole object; anyone else
 *    sees them read-only, and is told when the host changes them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';

HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
vi.mock('../fx/playDef', async (orig) => ({ ...(await orig<typeof import('../fx/playDef')>()), playDef: () => null }));
vi.mock('../remoteBoards', async (orig) => {
  const query = () => { const q = { select: () => q, in: () => q, eq: () => q, or: () => q, limit: () => Promise.resolve({ data: [], error: null }) }; return q; };
  return { ...(await orig<typeof import('../remoteBoards')>()), supabaseClient: () => ({ rpc: () => Promise.resolve({ data: [], error: null }), from: () => query() }) };
});
vi.mock('../versus/versusFlag', async (orig) => ({ ...(await orig<typeof import('../versus/versusFlag')>()), versusEnabled: () => true }));

const { mount } = await import('../renderedText.mount');
const { setIdentity } = await import('../identity');
const { sfx } = await import('../sfx');
const { default: PartyHome } = await import('./PartyHome');
const { useVersus } = await import('../versus/versusStore');
const { versusRemote } = await import('../versus/versusRemote');
type Room = import('../versus/versusRemote').VersusRoom;
type Role = import('../versus/versusRemote').VersusRole;

const member = (userId: string, role: Role) => ({ userId, role, displayName: userId, profile: {}, lastSeenAt: '' });
const GROUP = { v: 1 as const, mode: 'group' as const, modifiers: [] };
const roomOf = (members: ReturnType<typeof member>[], over: Partial<Room> = {}): Room =>
  ({ id: 'r', name: 'Room', host_user_id: 'host', status: 'open', members, current_match_id: null, options: null, options_rev: 1, ...over } as unknown as Room);

// jsdom lays nothing out: the seats side by side, the spectators' strip under them (screen px).
const BOXES: Record<string, [number, number, number, number]> = { p1: [100, 240, 200, 300], p2: [600, 240, 200, 300], stands: [250, 600, 400, 100], tile: [420, 620, 60, 60] };
const realRect = Element.prototype.getBoundingClientRect;
let ui: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const seat = this.closest('.vsr-seat');
    const key = seat ? (seat.classList.contains('vsr-s-p1') ? 'p1' : 'p2') : this.closest('.vsr-tile') ? 'tile' : this.matches('.vsr-stands') ? 'stands' : null;
    if (!key) return realRect.call(this);
    const [left, top, width, height] = BOXES[key]!;
    return { left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => null } as DOMRect;
  };
  (Element.prototype as { animate?: unknown }).animate = function () { return { finish() {}, cancel() {} }; };
  for (const k of ['deny', 'play', 'sell', 'cardTouch', 'pulse', 'tick'] as const) vi.spyOn(sfx, k).mockImplementation(() => undefined);
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 200 })));
});
afterEach(() => {
  ui?.unmount(); ui = null;
  Element.prototype.getBoundingClientRect = realRect;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  useVersus.setState({ room: null, seatMove: null, error: null, screen: 'browser', optionsNotice: null } as never);
  setIdentity(null);
});

const flush = (ms = 0): Promise<void> => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
async function enter(me: string, room: Room): Promise<void> {
  setIdentity({ userId: me } as never);
  useVersus.setState({ screen: 'room', area: 'versus', match: null, error: null, seatMove: null, room } as never);
  ui = mount(<PartyHome onRankedStart={() => undefined} />);
  await flush();
}
const pointer = (type: string, target: EventTarget, x: number, y: number): void => {
  act(() => { target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 })); });
};
const dragTo = (el: Element, from: [number, number], to: [number, number]): void => {
  pointer('pointerdown', el, ...from);
  for (let i = 1; i <= 4; i++) pointer('pointermove', window, from[0] + ((to[0] - from[0]) * i) / 4, from[1] + ((to[1] - from[1]) * i) / 4);
};
const roleOf = (id: string): Role | undefined => useVersus.getState().room?.members.find((m) => m.userId === id)?.role;
const start = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('.ph-start')!;
const seats = (): NodeListOf<Element> => document.querySelectorAll('.vsr-seat');

describe('the seats and Start (R-VERSUS-GROUP-05)', () => {
  it('a 1v1 has two seats; a Group has four, and the host can start with three seated but not with two', async () => {
    await enter('host', roomOf([member('host', 'p1')]));
    expect(seats()).toHaveLength(2);
    act(() => { useVersus.setState({ room: roomOf([member('host', 'p1'), member('b', 'p2')], { options: GROUP }) } as never); });
    expect(seats()).toHaveLength(4);
    expect(start().getAttribute('aria-disabled') === 'true' || start().disabled).toBe(true);
    act(() => { useVersus.setState({ room: roomOf([member('host', 'p1'), member('b', 'p2'), member('c', 'p4')], { options: GROUP }) } as never); });
    expect(start().getAttribute('aria-disabled') === 'true' || start().disabled).toBe(false);
  });
});

describe('dragging my card (R-VERSUS-DRAG-SEAT-01)', () => {
  const tile = (name: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('.vsr-tile')].find((t) => t.getAttribute('aria-label')!.includes(name))!;

  it('onto an open seat takes it, with the landing sound', async () => {
    const call = vi.spyOn(versusRemote, 'takeSeat').mockImplementation(async (_id, role) => roomOf([member('me', role), member('you', 'spectator')]));
    await enter('me', roomOf([member('me', 'spectator'), member('you', 'spectator')]));
    dragTo(document.querySelector('.vsr-tile.vsr-tyou')!, [450, 650], [200, 400]);
    pointer('pointerup', window, 200, 400);
    expect(call).toHaveBeenCalledWith('r', 'p1');
    expect(sfx.play).toHaveBeenCalled();
    await flush();
    expect(roleOf('me')).toBe('p1');
    expect(document.querySelector('.vsr-ghost')).toBeNull();
  });

  it('onto a seat someone holds is refused: no call, the deny sound, and the card springs back', async () => {
    const call = vi.spyOn(versusRemote, 'takeSeat');
    await enter('me', roomOf([member('me', 'spectator'), member('you', 'p2')]));
    dragTo(document.querySelector('.vsr-tile.vsr-tyou')!, [450, 650], [700, 400]);
    expect(document.querySelector('.vsr-ghost')).not.toBeNull();
    pointer('pointerup', window, 700, 400);
    expect(call).not.toHaveBeenCalled();
    expect(sfx.deny).toHaveBeenCalled();
    expect(document.querySelector('.vsr-ghost.vsr-snap')).not.toBeNull();
    expect(roleOf('me')).toBe('spectator');
  });

  it('up from my seat goes to the spectators, with the sell sound', async () => {
    const call = vi.spyOn(versusRemote, 'takeSeat').mockImplementation(async (_id, role) => roomOf([member('me', role)]));
    await enter('me', roomOf([member('me', 'p1')]));
    dragTo(document.querySelector('.vsr-s-p1')!, [200, 400], [205, 20]);
    await flush(40); // the drag's frame publishes the zone
    expect(document.querySelector('.vsr-sellband.vsr-on')).not.toBeNull();
    pointer('pointerup', window, 205, 20);
    expect(call).toHaveBeenCalledWith('r', 'spectator');
    expect(sfx.sell).toHaveBeenCalled();
  });

  it("nobody else's card drags, in the stands or in a seat", async () => {
    const call = vi.spyOn(versusRemote, 'takeSeat');
    await enter('me', roomOf([member('you', 'spectator'), member('them', 'p2'), member('me', 'spectator')]));
    for (const [el, at] of [[tile('you'), [450, 650]], [document.querySelector('.vsr-s-p2')!, [700, 400]]] as [Element, [number, number]][]) {
      dragTo(el, at, [200, 400]);
      expect(document.querySelector('.vsr-ghost')).toBeNull();
      pointer('pointerup', window, 200, 400);
    }
    expect(call).not.toHaveBeenCalled();
  });
});

describe('the room rules (R-VERSUS-OPTIONS-01)', () => {
  const option = (name: string): HTMLButtonElement => [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Modifier"] button')].find((b) => b.textContent === name)!;

  it('the host picks a modifier while the room is open; the server call carries the whole object', async () => {
    const set = vi.spyOn(versusRemote, 'setOptions').mockResolvedValue(roomOf([member('host', 'p1')], { options: { ...GROUP, modifiers: ['summit'] }, options_rev: 2 }));
    await enter('host', roomOf([member('host', 'p1')], { options: GROUP }));
    act(() => { option('Summit').click(); });
    await flush();
    expect(set).toHaveBeenCalledWith('r', { v: 1, mode: 'group', modifiers: ['summit'] });
  });

  it('everyone else sees them read-only, and is told when the host changes them', async () => {
    const set = vi.spyOn(versusRemote, 'setOptions');
    await enter('b', roomOf([member('host', 'p1'), member('b', 'spectator')], { options: GROUP }));
    act(() => { option('Summit').click(); });
    expect(set).not.toHaveBeenCalled();
    act(() => { useVersus.setState({ room: roomOf([member('host', 'p1'), member('b', 'spectator')], { options: { v: 1, mode: 'duel', modifiers: ['freedom'] }, options_rev: 2 } as never) } as never); });
    expect(document.querySelector('.vsr-notice')?.textContent).toBe('Room options changed: 1v1 · Freedom');
  });
});
