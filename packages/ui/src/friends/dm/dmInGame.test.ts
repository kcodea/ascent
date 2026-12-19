// @vitest-environment jsdom
/**
 * DIRECT MESSAGES IN A GAME (R-DM-INGAME-01): how a new message pops, gated by Do not disturb, "Show direct messages
 * in game" and a muted friend; the mute list is kept per friend (case-insensitive) and survives a reload.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { dmPopKind, isDmFriendMuted, setDmDnd, setDmFriendMuted, setDmInGame, useDmPopPrefs } from './dmInGame';

const AMY = 'AAAAAAAA-0000-4000-8000-000000000002';
afterEach(() => { setDmDnd(false); setDmInGame(true); setDmFriendMuted(AMY, false); });

describe('how a DM pops', () => {
  it('a game shows the bubble, the menus the toast (the defaults)', () => {
    const p = useDmPopPrefs.getState();
    expect(p).toMatchObject({ inGame: true, dnd: false });
    expect(dmPopKind(p, AMY, true)).toBe('bubble');
    expect(dmPopKind(p, AMY, false)).toBe('toast');
  });
  it('"Show direct messages in game" off: nothing in a game, the toast on the menus', () => {
    setDmInGame(false);
    expect(dmPopKind(useDmPopPrefs.getState(), AMY, true)).toBe('none');
    expect(dmPopKind(useDmPopPrefs.getState(), AMY, false)).toBe('toast');
  });
  it('Do not disturb: nothing anywhere', () => {
    setDmDnd(true);
    expect(dmPopKind(useDmPopPrefs.getState(), AMY, true)).toBe('none');
    expect(dmPopKind(useDmPopPrefs.getState(), AMY, false)).toBe('none');
  });
  it('a muted friend never pops, others still do; the list is saved', () => {
    setDmFriendMuted(AMY, true);
    expect(isDmFriendMuted(AMY.toLowerCase())).toBe(true);
    expect(dmPopKind(useDmPopPrefs.getState(), AMY.toLowerCase(), true)).toBe('none');
    expect(dmPopKind(useDmPopPrefs.getState(), 'someone-else', true)).toBe('bubble');
    expect(JSON.parse(localStorage.getItem('ascent.dm.muted') ?? '[]')).toEqual([AMY.toLowerCase()]);
    setDmFriendMuted(AMY, false);
    expect(isDmFriendMuted(AMY)).toBe(false);
  });
});
