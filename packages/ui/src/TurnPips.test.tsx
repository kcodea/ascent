/**
 * TURN PIPS (owner ask 2026-12-03, R-TEXT-TURN-PIPS-01): the one turn-countdown badge. One pip per WAITING turn (the
 * period minus the firing turn): empty on the first turn of the wait, one more lit each turn, every pip lit and pulsing
 * on the turn it fires ("empty, then 1 full, then 2 full and pulsing"). The words come from the same model, so "Next
 * turn" always sits beside all-but-one lit. A wait over 6 pips draws the last 6 plus a turns-left number.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CadenceGem, PIP_CAP, TurnPips, turnPipModel } from './TurnPips';

const html = (period: number, turnsLeft: number, extra: { name?: string; verb?: string } = {}): string =>
  renderToStaticMarkup(<TurnPips countdown={{ period, turnsLeft }} {...extra} />);
const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length;
const read = (period: number, turnsLeft: number) => {
  const m = turnPipModel({ period, turnsLeft });
  return `${m.filled}/${m.shown}${m.ready ? ' pulse' : ''} ${m.words}`;
};

describe('turnPipModel', () => {
  it('a 3-turn wait: empty, then 1 of 2 ("Next turn"), then both lit and pulsing ("This turn")', () => {
    expect([2, 1, 0].map((left) => read(3, left))).toEqual(['0/2 In 2 turns', '1/2 Next turn', '2/2 pulse This turn']);
  });
  it('a 2-turn wait: one pip, empty then lit and pulsing', () => {
    expect([1, 0].map((left) => read(2, left))).toEqual(['0/1 Next turn', '1/1 pulse This turn']);
  });
  it('"Next turn" always sits beside all-but-one lit; "This turn" beside all lit', () => {
    for (let period = 2; period <= 7; period++) {
      const next = turnPipModel({ period, turnsLeft: 1 });
      expect(next.words).toBe('Next turn');
      expect(next.filled).toBe(next.shown - 1);
      const now = turnPipModel({ period, turnsLeft: 0 });
      expect([now.words, now.filled === now.shown, now.ready]).toEqual(['This turn', true, true]);
    }
  });
  it(`a wait over ${PIP_CAP} pips draws the last ${PIP_CAP}, with the turns left as a number while the row is empty`, () => {
    expect(turnPipModel({ period: 10, turnsLeft: 9 })).toMatchObject({ shown: 6, filled: 0, more: 9 });
    expect(turnPipModel({ period: 10, turnsLeft: 6 })).toMatchObject({ shown: 6, filled: 0, more: 6 });
    expect(turnPipModel({ period: 10, turnsLeft: 5 })).toMatchObject({ shown: 6, filled: 1, more: null });
    expect(turnPipModel({ period: 10, turnsLeft: 1 })).toMatchObject({ shown: 6, filled: 5, more: null, words: 'Next turn' });
    expect(turnPipModel({ period: 10, turnsLeft: 0 })).toMatchObject({ shown: 6, filled: 6, ready: true, more: null });
  });
  it('the aria words', () => {
    expect(turnPipModel({ period: 4, turnsLeft: 2 }).label).toBe('1 of 3, opens in 2 turns');
    expect(turnPipModel({ period: 3, turnsLeft: 1 }, 'fires').label).toBe('1 of 2, fires next turn');
    expect(turnPipModel({ period: 3, turnsLeft: 0 }).label).toBe('2 of 2, opens this turn');
  });
  it('clamps nonsense input instead of drawing negative pips', () => {
    expect(turnPipModel({ period: 3, turnsLeft: 9 })).toMatchObject({ shown: 2, filled: 0 });
    expect(turnPipModel({ period: 0, turnsLeft: -2 })).toMatchObject({ shown: 1, filled: 1, ready: true });
  });
});

describe('<TurnPips>', () => {
  it('renders the pips, lit ones marked, with the aria-label and no native tooltip', () => {
    const s = html(4, 1, { name: 'Runeforge' });
    expect(count(s, /class="tpip( on)?"/g)).toBe(3);
    expect(count(s, /class="tpip on"/g)).toBe(2);
    expect(s).toContain('aria-label="Runeforge: 2 of 3, opens next turn"');
    expect(s).toContain('role="img"');
    expect(s).not.toContain('title=');
    expect(s).not.toContain('turnpips ready');
  });
  it('the ready state: every pip lit and the pulse class on', () => {
    const s = html(3, 0);
    expect(count(s, /class="tpip on"/g)).toBe(2);
    expect(s).toContain('turnpips ready');
  });
  it('a long wait shows the capped row and the turns-left number', () => {
    const s = html(10, 9);
    expect(count(s, /class="tpip( on)?"/g)).toBe(PIP_CAP);
    expect(s).toContain('<span class="tpip-more" aria-hidden="true">9</span>');
  });
});

describe('<CadenceGem> (a minion countdown)', () => {
  it('grey on a turn it does not fire, gold and pulsing on the turn it fires', () => {
    expect(renderToStaticMarkup(<CadenceGem countdown={{ period: 2, turnsLeft: 1 }} />)).toContain('class="cplate cadgem"');
    expect(renderToStaticMarkup(<CadenceGem countdown={{ period: 2, turnsLeft: 0 }} name="Bellringer Voss" />))
      .toMatch(/class="cplate cadgem ready".*aria-label="Bellringer Voss: 1 of 1, fires this turn"/);
  });
});
