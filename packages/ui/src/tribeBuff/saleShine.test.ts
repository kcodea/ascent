import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, reduceWithPresentation, type BoardCard, type RunState } from '@game/sim';
import type { CombatEvent, ConsequenceEvent } from '@game/core';
import { groupBuffCasts } from '../choreo/channels/buffCast';
import type { Moment } from '../choreo/compile';
import { normalizePresentationBatch } from '../choreographer/adapters/presentationBatchAdapter';
import { compileTimeline } from '../choreographer/compileTimeline';
import { sharesTribeCast, sharesTribeGift, tribeGift, tribeGiftBeats } from './tribeGift';

/** R-FX-SALE-GIVER-01 (owner 2026-12-29: "it shoudl be the tribe buff animation, the shine one", then "Yes to removing self
 * buff from others like salesy"). */
const SAILSEY = 's6_dw3_salezarsails';
const KOBOLD = Object.values(CARD_INDEX).find((c) => c.tribe === 'kobold' && !c.spell && !c.ruby && !c.token)!;
const card = (id: string, uid: string): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false } as BoardCard;
};
const sell = (...ids: string[]): RunState => reduce({
  ...createRun(11, 'warden', 'ascent', undefined, 'set6'), phase: 'recruit', embers: 5, hand: [],
  board: [...ids.map((id, i) => card(id, `m${i}`)), card('pack', 'sold')],
} as RunState, { type: 'sell', uid: 'sold' });

describe('a minion that raises its allies and itself plays only its tribe effect', () => {
  it('Sailsey: every other Dwarf gets the shine from her, and her own gain is part of it', () => {
    const s = sell(SAILSEY, 'dw_brewer', 'dw_recruiter');
    expect(s.recruitBuffFx.map((e) => [e.targetUid, tribeGift(e)])).toEqual([['m1', 'dwarf'], ['m2', 'dwarf']]);
    expect(sharesTribeGift('m0', SAILSEY, s)).toBe(true);
    expect(sharesTribeGift('m1', 'dw_brewer', s)).toBe(false);
  });
  it('with no ally to give to it keeps the self-buff effect', () => {
    expect(sharesTribeGift('m0', SAILSEY, sell(SAILSEY))).toBe(false);
  });
  it('others like her: Karwind raises your Dragons, himself among them', () => {
    const s = reduce({ ...createRun(11, 'warden', 'ascent', undefined, 'set6'), phase: 'recruit', embers: 5, tier: 6,
      hand: [card('alley', 'h')], board: [card('karwind', 'k'), card('frontdrake', 'd')] } as RunState, { type: 'play', uid: 'h', toIndex: 2 });
    expect(s.board.find((c) => c.uid === 'k')!.attack).toBeGreaterThan(CARD_INDEX['karwind']!.attack);
    expect(sharesTribeGift('k', 'karwind', s)).toBe(true);
  });
  it('a card with a self-buff effect of its own keeps it', () => {
    const fx = { ...sell(SAILSEY, 'dw_brewer') };
    fx.recruitBuffFx = fx.recruitBuffFx.map((e) => ({ ...e, sourceCardId: 'd2_embermouth' }));
    expect(sharesTribeGift('m0', 'd2_embermouth', fx)).toBe(false);
  });

  const buff = (source: string, target: string, over = {}): CombatEvent => ({ type: 'buff', source, target, attack: 1, health: 1, step: 1, ...over }) as CombatEvent;
  const casts = (events: CombatEvent[]) => groupBuffCasts({ start: 0, end: events.length } as Moment, events);
  const cards = new Map([['g', 'karwind'], ['x', 'frontdrake'], ['k', KOBOLD.id], ['s', SAILSEY]]);
  it('in a fight the same: only for the giver, only while it gives to an ally itself', () => {
    expect(sharesTribeCast('g', cards, casts([buff('g', 'x'), buff('g', 'g')]))).toBe(true);
    expect(sharesTribeCast('x', cards, casts([buff('g', 'x'), buff('x', 'x')]))).toBe(false);
    expect(sharesTribeCast('g', cards, casts([buff('g', 'g')]))).toBe(false);
    expect(sharesTribeCast('g', cards, casts([buff('g', 'x', { spellId: 'growth' }), buff('g', 'g')]))).toBe(false); // the spell's own effect
  });
  it('a tribe that has the ribbon keeps the rings: the ribbon draws nothing on its giver', () => {
    expect(sharesTribeCast('k', cards, casts([buff('k', 'x'), buff('k', 'k')]))).toBe(false);
  });
  it('at End of Turn, on the beats where the giver raises an ally', () => {
    const at = (beatId: string, uid: string, over = {}) => ({ beatId, consequence: { payload: { type: 'statsChanged', target: { zone: 'board', uid, side: 'player' }, attack: 1, health: 1, permanent: true, channel: 'ordinary', ...over } } });
    const beat = (id: string, uid: string, cardId: string) => ({ id, source: { kind: 'minion', uid, id: cardId } });
    const turn = {
      beats: [beat('both', 'g', 'karwind'), beat('alone', 'g', 'karwind'), beat('spell', 'g', 'karwind')],
      consequenceDeliveries: [at('both', 'g'), at('both', 'x'), at('alone', 'g'), at('spell', 'x', { spellId: 'growth' })],
    } as unknown as Parameters<typeof tribeGiftBeats>[0];
    expect([...tribeGiftBeats(turn)]).toEqual(['both']);
  });
  it.each([['karwind', ['d2_shrieker', 'd2_broodfire']], ['spore', ['d2_shrieker', 'alley']]])('a Shout set off at End of Turn: what %s gives for it is its own beat, not the shouter\'s', (giver, others) => {
    const s = { ...createRun(11, 'warden', 'ascent', undefined, 'set2'), phase: 'recruit', embers: 5, tier: 6, wave: 5, hand: [], board: [...others, giver].map((id, i) => card(id, `m${i}`)) } as RunState;
    const { batch } = reduceWithPresentation(s, { type: 'faceOmen' }, true), t = compileTimeline(normalizePresentationBatch(batch!));
    const gains = t.consequenceDeliveries.flatMap((d) => { const c = d.consequence.payload as ConsequenceEvent, b = t.beats.find((x) => x.id === d.beatId)!; return c.type === 'statsChanged' && b.source.uid === 'm2' ? [{ to: c.target.uid, beat: b.id }] : []; });
    expect(gains.map((g) => g.to)).toEqual(expect.arrayContaining(['m0', 'm1', 'm2']));
    const gifts = tribeGiftBeats(t);
    for (const g of gains) expect(gifts.has(g.beat), 'the giver is lit with them, no rings').toBe(true);
  });
  it('the Shop, End of Turn and fight cues all ask', () => {
    const recruit = readFileSync(new URL('../Recruit.tsx', import.meta.url), 'utf8'), score = readFileSync(new URL('../choreo/score.ts', import.meta.url), 'utf8');
    expect(recruit).toContain('sharesTribeGift(uid, cardId, run)) continue;');
    expect(recruit).toContain('if (giftBeats.has(beatId)) {');
    expect(score).toContain('sharesTribeCast(sb.uid, ctx.cardIds, gifts)) continue;');
  });
});
