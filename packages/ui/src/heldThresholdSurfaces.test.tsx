// @vitest-environment jsdom
/**
 * THE HELD THRESHOLD ON THE STORED-RECORD SURFACES (live card-text rule, owner 2026-12-03). Rune of the Returning Pack keeps
 * the threshold it was armed at, so a run that bought it at 6 must read "6 Beasts" on every surface, including the two that
 * used to print the content default: the Duos history card's member boards and the lobby picker's seat rune row.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import type { MatchBoard, MatchSeat, DuosHistoryMember } from '@game/sim';
import { duosBoardOfSnapshot, parseDuosHistory } from '@game/sim/versus/duosHistory';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

const { MemberBoard } = await import('./duosHistory/DuosGameCard');
const { SeatRuneRow } = await import('./matchDetails/LobbyPicker');
const { mount } = await import('./renderedText.mount');

const SIX = 'Whenever you summon 6 Beasts in combat, get a random Beast. (0/6)';

/** Hover the rune emblem and read its floating tip (portalled into the stage host). */
function hoverTip(container: HTMLElement): string {
  const el = container.querySelector('.cv2-rune');
  expect(el, 'the rune emblem rendered').not.toBeNull();
  act(() => { el!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
  act(() => { vi.advanceTimersByTime(500); });
  return document.querySelector('.cv2-rune-tip-body')?.textContent ?? '';
}

describe('stored boards print the threshold the run held', () => {
  const m = mount(null);
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { m.render(null); vi.useRealTimers(); });
  afterAll(() => m.unmount());

  it('Duos history: a member board captured from a run holding the Pack at 6 reads 6 Beasts', () => {
    const board = duosBoardOfSnapshot({ minions: [], tier: 5, runes: ['rune_returning_pack'], questMods: { runeReturningPack: 6 } }, 9)!;
    expect(board.runeLive?.returningPack).toEqual({ count: 0, per: 6 });
    // Through the stored record and back, as Recent Games reads it.
    const back = parseDuosHistory({ v: 1, mode: 'ranked', endRound: 9, teams: [{ team: 'a', kind: 'player', members: [{ seat: 's0', name: 'Me', heroId: '', board }] }] });
    const member = back!.teams[0]!.members[0]! as DuosHistoryMember;
    expect(member.board?.runeLive?.returningPack, 'the stored record keeps it').toEqual({ count: 0, per: 6 });
    m.render(<MemberBoard m={member} label="You" />);
    expect(hoverTip(m.container)).toBe(SIX);
  });

  it('lobby picker: a seat whose stored board held the Pack at 6 reads 6 Beasts', () => {
    const board: MatchBoard = { round: 9, tier: 5, minions: [], runes: ['rune_returning_pack'], runeLive: { returningPack: { count: 0, per: 6 } } };
    const seat = { id: 's3', name: 'Rival', board } as unknown as MatchSeat;
    m.render(<SeatRuneRow seat={seat} />);
    expect(hoverTip(m.container)).toBe(SIX);
  });
});
