import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { liveCardText, type LiveTextParams } from './instView';

/**
 * GRIM "Improves with Spell Power" (owner card notes 2026-11-29, every set). The printed +8/+8 is the grant the Echo would
 * make RIGHT NOW: (8 + the side's Shop-spell power) per stat, doubled when Gilded. One helper (`spellPowerEchoText`) on
 * the one chain (`liveCardText`) that the Shop / board / hand surfaces and the combat card (`Unit.tsx`, which passes the
 * fighting side's live spell power as `spellBonus` / `spellBonusH`) both read.
 */
const base: LiveTextParams = {
  tier: 1, golden: false,
  spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0,
  spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0,
  undeadBuyAtk: 0, soulsmanGold: 0,
};
const TAIL = ' Improves with **Spell Power**.';

describe('Grim live text: the current grant with spell power folded in', () => {
  it('prints the owner text, plain and gilded, with no spell power', () => {
    const d = CARD_INDEX['grim']!;
    expect(d.text).toBe(`**Echo:** Give all Friendly and summoned Beasts **+8/+8**.${TAIL}`);
    expect(d.goldenText).toBe(`**Echo:** Give all Friendly and summoned Beasts **+16/+16**.${TAIL}`);
    const t = liveCardText('grim', base);
    expect([t.text, t.goldenText]).toEqual([d.text, d.goldenText]);
  });

  it('folds the spell power into each stat, and Gilded doubles the total', () => {
    expect(liveCardText('grim', { ...base, spellBonus: 2, spellBonusH: 3 }).text)
      .toBe(`**Echo:** Give all Friendly and summoned Beasts {{+10/+11}}.${TAIL}`);
    expect(liveCardText('grim', { ...base, spellBonus: 2, spellBonusH: 3, golden: true }).goldenText)
      .toBe(`**Echo:** Give all Friendly and summoned Beasts {{+20/+22}}.${TAIL}`);
    expect(liveCardText('grim', { ...base, spellBonus: 0, spellBonusH: 1 }).text).toContain('{{+8/+9}}');
  });

  it('no other tribe-buff Echo picks the helper up (Armadiyo has no spell power flag)', () => {
    const others = Object.values(CARD_INDEX).filter((c) => c.id !== 'grim' && c.effects.some((e) => e.do === 'deathrattleBuffTribe'));
    expect(others.length).toBeGreaterThan(0);
    for (const c of others) expect(liveCardText(c.id, { ...base, spellBonus: 5, spellBonusH: 5 }).text, c.id).toBe(liveCardText(c.id, base).text);
  });

  it.each([[false, 'player'], [true, 'player'], [false, 'enemy'], [true, 'enemy']] as const)(
    'COMBAT golden=%s on the %s side: the printed number is exactly what the Echo grants', (golden, side) => {
      const sp = { attack: 4, health: 1 };
      const team: BoardMinion[] = [
        { cardId: 'grim', attack: 1, health: 1, keywords: ['T'], golden },
        { cardId: 'seaurchin', attack: 1, health: 90000, keywords: [] },
      ];
      const wall: BoardMinion[] = [{ cardId: 'sandbag', attack: 60, health: 400000 }];
      const mine = combatSide({ tier: 6, spellPowerAtk: sp.attack, spellPowerHp: sp.health });
      const r = side === 'player'
        ? simulate(team, wall, makeRng(3), CARD_INDEX, mine, combatSide({ tier: 1 }))
        : simulate(wall, team, makeRng(3), CARD_INDEX, combatSide({ tier: 1 }), mine);
      const grim = r.initial[side].find((m) => m.cardId === 'grim')!.uid;
      const grants = r.events.filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff' && e.source === grim);
      expect(grants).toHaveLength(1);
      // What Unit.tsx hands the chain: the fighting side's spell power.
      const t = liveCardText('grim', { ...base, golden, spellBonus: sp.attack, spellBonusH: sp.health });
      expect((golden ? t.goldenText : t.text)!).toContain(`{{+${grants[0]!.attack}/+${grants[0]!.health}}}`);
    });
});
