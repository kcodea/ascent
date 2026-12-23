import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { runeFxAnchor } from '@game/sim';
import { FireBuf } from '../felFire/fireMesh';
import { SPELL_FIRE } from '../spellEdge/spellEdgeDraw';
import { type Aim, cardPose, drawStudy, SMALL, STUDY } from './studyDraw';
import { POPS_MAX, STUDY_CLIPS, studyMix } from './studyMix';
import { QUICK_STUDY, studyInFight, studyInShop } from './studySource';

const AT = { x: 100, y: 100 }, sc = (text: string, source = 'v', spellId?: string): CombatEvent => ({ type: 'sc', source, text, ...(spellId ? { spellId } : {}) }) as CombatEvent;

/** R-FX-QUICK-STUDY-01: the card burns up and passes its fire on, whoever cast it. */
describe('was it Quick Study?', () => {
  it('names a real card', () => expect(CARD_INDEX[QUICK_STUDY]?.spell).toBe(true));
  it('from your hand: it burns where you dropped it', () => {
    expect(studyInShop({ spellPowerFxUid: 'q' }, { uid: 'q', cardId: QUICK_STUDY, at: AT })).toEqual({ at: AT });
  });
  it('a spell you dropped earlier does not claim a later gain', () => {
    expect(studyInShop({ spellPowerFxUid: 'daniel' }, { uid: 'q', cardId: QUICK_STUDY, at: AT })).toBeNull();
    expect(studyInShop({ spellPowerFxUid: 'g' }, { uid: 'g', cardId: 'growth', at: AT })).toBeNull();
  });
  it('from a minion or a rune: out of whoever cast it', () => {
    expect(studyInShop({ castFx: [{ source: { kind: 'minion', uid: 'm', cardId: 'voxus' }, spellId: QUICK_STUDY, phase: 'recruit' }] }, null)).toEqual({ by: 'm' });
    expect(studyInShop({ castFx: [{ source: { kind: 'rune', id: 'r' }, spellId: QUICK_STUDY, phase: 'recruit' }] }, null)).toEqual({ by: runeFxAnchor('r') });
  });
  it('in a fight: only the gain its own cast logged', () => {
    const log = [sc('+1/+1 Spell Power'), sc('Voxus casts Quick Study', 'v', QUICK_STUDY), sc('+1/+1 Spell Power', 'other'), sc('Voxus casts Quick Study', 'v', QUICK_STUDY)];
    expect([0, 1, 2, 3].map((i) => studyInFight(log, i))).toEqual([true, false, false, false]);
  });
});

describe('its sound, the "Magic" mix', () => {
  it('one pop for each spell the fire reaches, three at most, each a little higher; then the last shimmer', () => {
    const pops = (hits: number[]): number[][] => studyMix(hits).filter((c) => c[1] === 'fx/glass-pop').map((c) => [c[0], c[3]]);
    expect(pops([340, 385, 430])).toEqual([[340, 1], [385, 1.08], [430, 1.16]]);
    expect(pops([340, 354, 368, 382, 396])).toHaveLength(POPS_MAX);
    expect(studyMix([STUDY.caster]).map((c) => c[1])).toEqual([...STUDY_CLIPS]);
  });
  it('an opponent\'s cast, or an empty hand: only the burn', () => expect(studyMix([]).map((c) => c[1])).toEqual(['fx/reveal-shimmer', 'fx/flurry-whoosh']));
});

describe('the picture', () => {
  it('a caster\'s card jumps out of it; a dropped one is there at once; both are gone once burnt', () => {
    const from = { x: 100, y: 300 }, start = cardPose(-STUDY.pop, AT, from)!;
    expect(start.y).toBeCloseTo(300); expect(start.s).toBeLessThan(0.5);
    expect(cardPose(0, AT, from)!.y).toBeCloseTo(100);
    expect(cardPose(0, AT, null)!.al).toBe(1);
    expect(cardPose(300, AT, null)).toBeNull();
  });
  it('is violet, fits its surface with a full hand, and leaves nothing behind', () => {
    const aims: Aim[] = Array.from({ length: 10 }, (_, j) => ({ x: j * 90, y: 500, hit: STUDY.spells + j * 14 })), buf = new FireBuf();
    let most = 0;
    for (let t = -STUDY.pop; t <= STUDY.end + 60; t += 10) { buf.reset(); drawStudy(buf, t, AT, SMALL, { x: 100, y: 300 }, aims); most = Math.max(most, buf.n); }
    expect(most).toBeGreaterThan(200); expect(most).toBeLessThan(buf.max);
    expect(buf.n).toBe(0);
    expect(SPELL_FIRE.ramps).toHaveLength(2);
  });
});
