import type { CombatEvent } from '@game/core';
import { describe, expect, it } from 'vitest';
import { bindingFor } from './bindings';
import { keywordsFiredIn } from './channels/keywordFired';
import { SCORE_DEFAULTS } from './score';

const ev = (e: unknown): CombatEvent => e as CombatEvent;
const attack = ev({ type: 'attack', attacker: 'a', defender: 'b' });
const lost = (target: string, keyword: string): CombatEvent => ev({ type: 'keywordLost', target, keyword, source: 'a' });
const gain = (target: string, keyword: string): CombatEvent => ev({ type: 'keyword', target, keyword });
const read = (events: CombatEvent[]) => keywordsFiredIn({ start: 0, end: events.length, primary: events[0]! }, events);

describe('R-FX-COMBAT-LOOKS-01: a keyword gained or lost inside another moment shows', () => {
  it('a Tauntbreaker\'s strip plays on the minion it struck, once, though it took two keywords', () => {
    expect(read([attack, lost('b', 'T'), lost('b', 'R')])).toEqual([{ uid: 'b', kind: 'keywordLost' }]);
  });
  it('a keyword with a travel of its own is left to that travel', () => {
    for (const kw of ['DS', 'R', 'V', 'W', 'CR', 'T', 'RW']) expect(read([attack, gain('b', kw)]), kw).toEqual([]);
    expect(read([attack, gain('b', 'RB')])).toEqual([{ uid: 'b', kind: 'keyword' }]);
  });
  it('the event that leads its moment is played by the moment, not twice', () => {
    expect(read([lost('b', 'T')])).toEqual([]);
    expect(read([gain('b', 'RB'), gain('c', 'RB')])).toEqual([{ uid: 'c', kind: 'keyword' }]);
  });
  it('is on every kind of moment, once, and both effects are bound', () => {
    for (const [kind, cues] of Object.entries(SCORE_DEFAULTS)) expect(cues.filter((c) => c.ch === 'keywordFx').length, kind).toBe(1);
    expect(bindingFor(null, 'keyword')?.def).toBe('keyword-gain');
    expect(bindingFor(null, 'keywordLost')?.def).toBe('keyword-lost');
  });
});
