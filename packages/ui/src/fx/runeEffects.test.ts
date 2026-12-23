import { describe, expect, it, vi } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type ConsequenceEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { coalesceBuffFxByTarget } from '../buffFxConfig';
import { groupBuffCasts } from '../choreo/channels/buffCast';
import { compileMoments } from '../choreo/compile';
import { impRuneOf, lonelyImpAuras } from '../choreo/impBuffs';
import { replayOrder } from '../choreo/replayOrder';
import { popsIn } from '../shopStir/fightPlan';
import { popRuneOf } from '../shopStir/shopNote';
import { isSoulBuff } from '../choreo/undeadAura';
import { presentConsequence, type PresenterContext } from '../choreographer/consequencePresenters';
import type { CompiledBeat } from '../choreographer/timelineTypes';

/** Runes, Ancients, Equipment and hero powers play the effects the minions have (owner 2026-12-23). */
const bm = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => ({ cardId, attack: 2, health: 3, keywords: [], ...over }) as unknown as BoardMinion;
const DWARF = Object.values(CARD_INDEX).find((c) => c.tribe === 'dwarf' && !c.tribe2 && !c.universalTribe && c.effects.length === 0)!.id;
const bothSides = [false, true];
function fight(mods: Record<string, unknown>, mine: BoardMinion[], flip: boolean, foes = [bm('sandbag', { attack: 6, health: 60 })]): { ev: CombatEvent[]; ids: Map<string, string> } {
  const me = combatSide({ tier: 6, questMods: mods as never }), foe = combatSide({ tier: 6 });
  const r = flip ? simulate(foes, mine, makeRng(3), CARD_INDEX, foe, me) : simulate(mine, foes, makeRng(3), CARD_INDEX, me, foe);
  const ids = new Map([...r.initial.player, ...r.initial.enemy].map((m) => [m.uid, m.cardId]));
  for (const e of r.events) if (e.type === 'summon') ids.set(e.minion.uid, e.minion.cardId);
  return { ev: replayOrder(r.events), ids };
}

describe('the Undead Aura from a rune (R-RUNE-SOUL-EDGE-01)', () => {
  it('a fight: what the Soul Furnace gives your Undead and the Grim Toast your Dwarves are blades, on both sides', () => {
    for (const flip of bothSides) {
      const mine = [bm('cryptwolf'), bm('cryptwolf'), bm('cryptwolf'), bm('cryptwolf'), bm('soulsman', { health: 90 }), bm(DWARF, { health: 90 })];
      const { ev, ids } = fight({ runeSoulToll: true, runeSoulFurnace: true, runeGrimToast: true }, mine, flip);
      const casts = compileMoments(ev).flatMap((m) => groupBuffCasts(m, ev));
      for (const label of ['Soul Furnace', 'Grim Toast']) {
        const his = casts.filter((c) => c.source === label);
        expect(his.length, label).toBeGreaterThan(0);
        expect(his.every((c) => isSoulBuff(c, ids)), label).toBe(true);
      }
      expect(casts.some((c) => c.source === 'Grim Toast' && ids.get(c.target) === DWARF)).toBe(true);
    }
    expect(isSoulBuff({ source: 'Soul Furnace', target: 'w' }, new Map([['w', DWARF]]))).toBe(false);
  });
  it('End of Turn: the rise is handed over with its beat, so the blades can be drawn', () => {
    const undeadAura = vi.fn();
    presentConsequence({ consequence: { type: 'auraChanged', aura: 'undeadAura', amount: 1 } as ConsequenceEvent, beat: { id: 'b9', source: { kind: 'rune', id: 'rune_wake' } } as CompiledBeat, ctx: { undeadAura } as unknown as PresenterContext });
    expect(undeadAura).toHaveBeenCalledWith('b9');
  });
});

describe('the Shop buffed in a fight by a rune (R-RUNE-SHOP-MIST-01)', () => {
  it('Reinvestment: one pop-up a summon over its badge, with what it gave, and no new beat; a foe\'s is not shown', () => {
    const mine = [bm('wolvesden'), bm('soulsman', { health: 90 })], mods = { runeReinvestment: { attack: 3, health: 4 } };
    const { ev } = fight(mods, mine, false), pops = popsIn(ev, 0, ev.length, () => false), summons = ev.filter((e) => e.type === 'questTrigger' && e.flag === 'runeReinvestment').length;
    expect(summons).toBeGreaterThan(1);
    expect(pops.map((p) => [popRuneOf(p.uid), p.one, p.fires.length])).toEqual([['runeReinvestment', false, summons]]);
    expect(pops[0]!.fires[0]).toMatchObject({ attack: 3, health: 4 });
    expect(popsIn(fight(mods, mine, true).ev, 0, 9999, () => true)).toEqual([]);
  });
});

describe('an Imp buff from a rune (R-RUNE-IMP-GRIN-01)', () => {
  it('a fight: Cinder Ledger\'s rise is traced to its own fire, on both sides; a minion\'s is not', () => {
    for (const flip of bothSides) {
      const { ev, ids } = fight({ runeCinderLedger: 6 }, [bm('cryptwolf'), bm('cryptwolf'), bm('cryptwolf'), bm('soulsman', { health: 90 })], flip);
      const alone = compileMoments(ev).flatMap((m) => lonelyImpAuras(ev, m.start, m.end, ids));
      expect(alone.length).toBeGreaterThan(0);
      for (const e of alone) expect([e.side, impRuneOf(ev, e)]).toEqual([flip ? 'enemy' : 'player', 'runeCinderLedger']);
    }
    const aura = { type: 'tribeAura', side: 'player', tribe: 'demon', aura: 'imp', step: 4 } as Extract<CombatEvent, { type: 'tribeAura' }>;
    expect(impRuneOf([{ type: 'questTrigger', flag: 'runeCinderLedger', side: 'player', step: 3 } as CombatEvent, aura], aura)).toBeNull();
    expect(impRuneOf([{ type: 'questTrigger', flag: 'runeCinderLedger', side: 'enemy', step: 4 } as CombatEvent, aura], aura)).toBeNull();
  });
  it('the Shop: a spell on the same Imp never swallows the rune\'s part', () => {
    const cast = { targetUid: 'i', attack: 4, health: 4 }, rune = { targetUid: 'i', attack: 2, health: 2, fromRune: 'rune_summoning' };
    expect(coalesceBuffFxByTarget([cast, rune])).toEqual([cast, rune]);
  });
  it('End of Turn: an Imp\'s gain in a beat where a rune raised it goes to the grin, once', () => {
    const gain = { type: 'statsChanged', target: { zone: 'board', uid: 'i', cardId: 'imp', side: 'player' }, attack: 2, health: 2 } as unknown as ConsequenceEvent;
    const ctx = { impRuneGain: vi.fn(() => true), statGain: vi.fn(), questTendril: vi.fn(), impAura: vi.fn() };
    const beat = { id: 'b1', source: { kind: 'spell', id: 'staffofguel' } } as unknown as CompiledBeat;
    presentConsequence({ consequence: gain, beat, ctx: ctx as unknown as PresenterContext });
    expect(ctx.impRuneGain).toHaveBeenCalledWith('b1', 'i', 2, 2);
    expect(ctx.statGain).not.toHaveBeenCalled();
    presentConsequence({ consequence: { type: 'auraChanged', aura: 'impAura', amount: 4, rune: 'rune_summoning' } as ConsequenceEvent, beat, ctx: ctx as unknown as PresenterContext });
    expect(ctx.impAura).toHaveBeenCalledWith(undefined, 'rune_summoning');
  });
});
