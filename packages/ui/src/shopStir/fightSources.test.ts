/**
 * EVERY MINION THAT CAN BUFF THE SHOP IN A FIGHT SHOWS IT (R-SHOP-STIR-02; owner 2026-12-21: "they have the ability to trigger their
 * effect in combat from cards like dawnclaw, so lets make sure the combat shop buff effects are also wired to them, etc").
 * Real fights: Dawnclaw's Echo triggers the Shout beside him, and Roomworks' Shout an End of Turn.
 */
import { describe, expect, it } from 'vitest';
import { ARCHIVED_CARDS, CARD_INDEX } from '@game/content';
import { combatSide, forkBaseId, makeRng, simulate, type BoardMinion } from '@game/core';
import { CARD_FX_CLIPS } from '../audio/codeClips';
import { popsIn } from './fightPlan';

const m = (cardId: string, attack = 0, health = 9999, x: Partial<BoardMinion> = {}): BoardMinion => ({ cardId, attack, health, ...x }) as BoardMinion;
const CLAW = m('b2_dawnclaw', 1, 1, { keywords: ['T'] }), DEFILER = (golden = false): BoardMinion[] => [m('dm_curator', 0, 9999, { golden }), CLAW, m('d2_roomworks')];
/** The Shop buffs of a fight's first giver of that card: how many circles, and what each repeat gives. */
function shown(id: string, board: BoardMinion[], side: Record<string, unknown> = {}) {
  const r = simulate(board, [m('sandbag', 50)], makeRng(4), CARD_INDEX, combatSide({ tier: 6, ...side }), combatSide({ tier: 6 }));
  const uid = r.initial.player.find((u) => u.cardId === id)!.uid;
  const p = popsIn(r.events, 0, r.events.length, (u) => u === uid);
  return { pops: p.map((x) => [x.one ? 1 : 3, x.fires[0]!.attack, x.fires[0]!.health]), next: r.playerNextShopBuff };
}
const triggered = (id: string, golden = false): BoardMinion[] => [m(id, 0, 9999, { golden }), CLAW];

const TOLD: Record<string, [BoardMinion[], number[], Record<string, unknown>?]> = {
  dm_butcher: [triggered('dm_butcher'), [3, 2, 2]],
  dm_malphas: [triggered('dm_malphas'), [3, 8, 8]],
  dm_tormentor: [triggered('dm_tormentor'), [1, 8, 8]],
  dm_hank: [[m('dm_hank', 1, 1, { keywords: ['T'] }), m('dm_velvet')], [1, 4, 3]],
  dm_hungerling: [[m('dm_hungerling', 1)], [3, 4, 4]],
  dm_curator: [DEFILER(), [3, 3, 3]],
  ce3_orbitkeeper: [[m('ce3_orbitkeeper'), CLAW, m('d2_roomworks')], [3, 6, 7]],
  ce3_shootingstar: [triggered('ce3_shootingstar'), [3, 9, 9], { spellsThisTurn: 2 }],
  ce3_accretionwarden: [triggered('ce3_accretionwarden'), [3, 3, 2]],
  // Season 1
  s6_dm_butcher: [triggered('s6_dm_butcher'), [3, 2, 3]],
  s6_dm_hungerling: [[m('s6_dm_hungerling', 1)], [3, 3, 3]],
  s6_dm_stanley: [[m('s6_dm_stanley', 1, 1, { keywords: ['T'] })], [3, 2, 2]],
};

describe('a Shop buff given in a fight', () => {
  it.each(Object.entries(TOLD))('%s says how much, and to how many', (id, [board, pop, side]) => {
    expect(shown(id, board, side).pops[0]).toEqual(pop);
  });
  it('a Gilded one says the doubled amounts; Rocket Power\'s total is what the next Shop gets', () => {
    expect(shown('dm_tormentor', triggered('dm_tormentor', true)).pops).toEqual([[1, 16, 16]]);
    expect(shown('dm_butcher', triggered('dm_butcher', true)).pops).toEqual([[3, 4, 4]]);
    expect(shown('ce3_shootingstar', triggered('ce3_shootingstar'), { spellsThisTurn: 2 }).next).toEqual({ attack: 9, health: 9 });
  });
  it('no other minion can: a new one needs its row here, and its sounds in CARD_FX_CLIPS', () => {
    const gives = /^(buffShopPermanent|buffRightmostSlotPermanent|buffThisShop|battlecryBuffThisShopPerSpellsThisTurn|rallyBuffShopPermanent|rallyCastShopBuffSpell|deathrattleBuffShopPermanent|deathrattleBuffRightmostSlot|aleCastBuffShop)$/;
    const live = Object.values(CARD_INDEX).filter((c) => !c.spell && !ARCHIVED_CARDS.some((a) => a.id === c.id) && c.effects.some((e) => gives.test(e.do) || (e.do === 'castSpell' && e.params?.spellId === 'staffofguel'))).map((c) => c.id);
    expect(live.filter((id) => !TOLD[id])).toEqual(['dw_aleus']); // an Ale cast in a fight: arena.ts gainShopBuff, the whole-Shop note
    for (const id of live) expect(CARD_FX_CLIPS[id] ?? CARD_FX_CLIPS[forkBaseId(id)], id).toContain('fx/rise-wisp');
  });
});
