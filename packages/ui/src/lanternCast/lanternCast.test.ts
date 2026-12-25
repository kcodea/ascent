import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { runeFxAnchor } from '@game/sim';
import { FireBuf } from '../felFire/fireMesh';
import { drawLantern, foldPose, landAt, LANTERN, lanternEnd, leaveAt, litScale, type Soul } from './lanternDraw';
import { LANTERN_CLIPS, lanternMix } from './lanternMix';
import { HAND_CAST_MS, LANTERN_ID, lanternInFight, lanternInShop } from './lanternSource';

const AT = { x: 100, y: 100 }, ev = (e: object): CombatEvent => e as CombatEvent;

/** R-FX-LANTERN-SOULS-01: one soul for each Undead, whoever cast it. */
describe('was it Lantern of Souls?', () => {
  it('names a real spell', () => expect(CARD_INDEX[LANTERN_ID]?.spell).toBe(true));
  it('from your hand: out of where you let go, and only for that moment', () => {
    const cast = { cardId: LANTERN_ID, at: AT, when: 1000 };
    expect(lanternInShop({}, cast, 1010)).toEqual({ at: AT });
    expect(lanternInShop({}, cast, 1000 + HAND_CAST_MS)).toBeNull();
    expect(lanternInShop({}, { ...cast, cardId: 'growth' }, 1010)).toBeNull();
  });
  it('from a minion or a rune: out of whoever cast it', () => {
    expect(lanternInShop({ castFx: [{ source: { kind: 'minion', uid: 'm', cardId: 'watcher' }, spellId: LANTERN_ID, phase: 'recruit' }] }, null, 0)).toEqual({ by: 'm' });
    expect(lanternInShop({ castFx: [{ source: { kind: 'rune', id: 'r' }, spellId: LANTERN_ID, phase: 'recruit' }] }, null, 0)).toEqual({ by: runeFxAnchor('r') });
  });
  it('in a fight: the caster named after the buffs, and never a later cast\'s', () => {
    const rise = ev({ type: 'tribeAura', tribe: 'undead', side: 'player' }), buff = ev({ type: 'buff', source: 'w', target: 'a', attack: 1, health: 0 }), line = ev({ type: 'sc', source: 'w', text: '', spellId: LANTERN_ID });
    expect(lanternInFight([rise, buff, buff, line], 0)).toBe('w');
    expect(lanternInFight([rise, buff, rise, line], 0)).toBeNull();
    expect(lanternInFight([rise, ev({ type: 'attack', attacker: 'x' }), line], 0)).toBeNull();
    expect(lanternInFight([rise, buff], 0)).toBeNull();
  });
});

describe('the picture', () => {
  const souls = (n: number): Soul[] => Array.from({ length: n }, (_, k) => ({ x: k * 140, y: 300, s: 1, tilt: 0, k, leave: leaveAt(k), land: landAt(k, k > 6), far: k > 6, taunt: k === 2, x0: AT.x, y0: AT.y }));
  it('a full board is lit well inside a Rally\'s wind-up (it hits at about 1140)', () => {
    expect(landAt(6, false)).toBeLessThan(800);
    expect(landAt(0, false)).toBe(LANTERN.leave + LANTERN.near + LANTERN.turn);
  });
  it('the spell\'s card is there at once and gone as the souls leave', () => {
    expect(foldPose(0, AT)!.al).toBe(1);
    expect(foldPose(LANTERN.leave + 60, AT)).toBeNull();
  });
  it('the minion ends at its own size', () => { expect(litScale(-1)).toBe(1); expect(litScale(900)).toBeCloseTo(1, 2); });
  it('fits its surfaces with 13 Undead, and leaves nothing behind', () => {
    const over = new FireBuf(), under = new FireBuf(), s = souls(13);
    let most = 0;
    for (let t = 0; t <= lanternEnd(s) + 20; t += 10) { over.reset(); under.reset(); drawLantern(over, under, t, AT, true, s); most = Math.max(most, over.n, under.n); }
    expect(most).toBeGreaterThan(200); expect(most).toBeLessThan(over.max);
    expect([over.n, under.n]).toEqual([0, 0]);
  });
});

describe('its sound, "Candle and souls"', () => {
  it('folds only when you cast it, and the puffs are on the landing', () => {
    expect(lanternMix(true, 630).map((c) => c[1])).toEqual([...LANTERN_CLIPS]);
    expect(lanternMix(false, 630).map((c) => c[1])).toEqual(LANTERN_CLIPS.slice(1));
    expect(lanternMix(true, 630).find((c) => c[1] === LANTERN_CLIPS[4])![0]).toBe(630);
  });
  it('with no Undead there is only the flame', () => expect(lanternMix(true, null)).toHaveLength(3));
});
