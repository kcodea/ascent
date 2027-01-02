// @vitest-environment jsdom
/** THE REPLAY SCREEN (R-REPLAY-THEATER-01), mounted over the real store and player. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { DEFAULT_BOT, combatFrameOf, createLobbyRun, deltaShopFrameOf, reduce, shopFrameOf, type ReplayFrame, type ReplayV2, type ShopView } from '@game/sim';
import { ReplayTheater } from './ReplayTheater';
import { endReplay, replayRoundMarks, startReplay } from './replayPlayer';
import { setReplayFrameOpen, useReplayFrame } from './replayPrefs';
import { useGame } from '../store';
import { mount, type Mounted } from '../renderedText.mount';

function capture(stopAtWave: number): ReplayFrame[] {
  let s = createLobbyRun(4242, 'brackus');
  const first = shopFrameOf(s, 'turnStart', 0);
  const frames: ReplayFrame[] = [first];
  let last: ShopView = first.view;
  let t = 0, guard = 0;
  while (s.phase !== 'gameover' && guard++ < 4000) {
    if (s.wave >= stopAtWave && s.phase === 'recruit') break;
    const a = DEFAULT_BOT.act(s), n = reduce(s, a);
    if (n === s) break;
    t += 2000;
    if (a.type === 'faceOmen' && n.lastCombat) frames.push(combatFrameOf(s, n, t));
    else if (n.phase === 'recruit' && s.phase !== 'recruit') { const f = shopFrameOf(n, 'turnStart', t); frames.push(f); last = f.view; }
    else if (n.phase === 'recruit') { const d = deltaShopFrameOf(last, n, a.type, t); frames.push(d.frame); last = d.view; }
    s = n;
  }
  return frames;
}
const replay: ReplayV2 = {
  version: 2, seed: 4242, heroId: 'brackus', mode: 'lobby', author: 'Sable', patch: 'test', frames: capture(4),
  result: { placement: 2, record: { wins: 0, losses: 0, draws: 0 }, finalBoard: null },
};

let ui: Mounted;
const all = (sel: string): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>(sel)];
const click = (el: HTMLElement): void => { act(() => { el.click(); }); };
const key = (k: string): void => { act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }); };
const session = (): NonNullable<ReturnType<typeof useGame.getState>['replaySession']> => useGame.getState().replaySession!;

beforeEach(() => { localStorage.clear(); setReplayFrameOpen(true); act(() => { startReplay(replay); }); ui = mount(<ReplayTheater />); });
afterEach(() => { ui.unmount(); act(() => { endReplay(); }); });

describe('the frame', () => {
  it('is the spectate frame, outside the stage, and gone when the replay is', () => {
    expect(all('.lvt.rpt.open > .lvt-rail')).toHaveLength(1);
    expect(all('.lvt.rpt.open > .lvt-bar')).toHaveLength(1);
    expect(document.documentElement.hasAttribute('data-lv-theater'), 'the game is drawn smaller, whole').toBe(true);
    expect(all('.replaybar, .roundrail'), 'nothing floats over the board').toHaveLength(0);
    act(() => { endReplay(); });
    expect(all('.rpt')).toHaveLength(0);
    expect(document.documentElement.hasAttribute('data-lv-theater')).toBe(false);
  });

  it('Tab hides it and shows it again, and the choice is kept', () => {
    key('Tab');
    expect(all('.rpt.shut')).toHaveLength(1);
    expect(useReplayFrame.getState().open).toBe(false);
    expect(localStorage.getItem('ascent.replay.frame')).toBe('0');
    key('Tab');
    expect(all('.rpt.open')).toHaveLength(1);
  });
});

describe('the rounds', () => {
  it('one tile a round: the tile opens its Shop, its end opens its fight', () => {
    const marks = replayRoundMarks();
    const tiles = all('.rpt-tile');
    expect(tiles).toHaveLength(marks.length);
    click(tiles[1]!.querySelector<HTMLElement>('.rpt-toshop')!);
    expect([session().round, session().phase]).toEqual([2, 'shop']);
    expect(all('.rpt-tile.on-shop')).toEqual([all('.rpt-tile')[1]]);
    click(all('.rpt-tile')[0]!.querySelector<HTMLElement>('.rpt-tofight')!);
    expect([session().round, session().phase, session().index]).toEqual([1, 'combat', marks[0]!.combatIndex]);
    expect(all('.rpt-tile.on-combat')).toEqual([all('.rpt-tile')[0]]);
    // The round the recording stops in has no fight.
    expect(all('.rpt-tile').at(-1)!.querySelector<HTMLButtonElement>('.rpt-tofight')!.disabled).toBe(true);
  });

  it('says so when the recording starts late', () => {
    act(() => { startReplay({ ...replay, partial: true, frames: replay.frames.filter((f) => f.wave >= 2).map((f, i) => (i === 0 ? { ...f } : f)) }); });
    expect(document.body.textContent).toContain('Rounds 2 to 4 were recorded');
  });
});

describe('the bar and the keys', () => {
  it('every speed is one click, and the keys drive the replay', () => {
    const speeds = all('.rpt-speeds button');
    expect(speeds.map((b) => b.textContent)).toEqual(['0.25x', '0.5x', '1x', '1.5x', '2x', '3x', '5x']);
    click(speeds[6]!);
    expect(session().speed).toBe(5);
    key(' ');
    expect(session().playing).toBe(false);
    key('ArrowRight');
    expect(session().index).toBe(1);
    key('ArrowDown');
    expect(session().round).toBe(2);
    key('End');
    expect(session().phase).toBe('combat');
    key('Home');
    expect([session().round, session().phase]).toEqual([2, 'shop']);
  });

  it('no dash and no "Recruit" in what the viewer reads', () => {
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/[—–]|--|recruit/i);
    for (const el of all('.rpt [aria-label], .rpt [data-tip]')) expect(`${el.getAttribute('aria-label')}${el.getAttribute('data-tip')}`).not.toMatch(/[—–]|--|recruit/i);
    expect(all('.rpt [title], .rpt title')).toHaveLength(0);
  });
});
