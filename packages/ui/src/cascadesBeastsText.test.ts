import { describe, it, expect } from 'vitest';
import { EQUIPMENT_INDEX } from '@game/content';
import { createRun, equipmentText, type RunState } from '@game/sim';
import { equipRepeatPerPlayedText, warColtText } from './cardText';
import { liveCardText, liveBoardView } from './instView';

/**
 * THE CASCADES BEASTS, live text (the CLAUDE.md hard rule: a card prints the CURRENT value of what it does, on both
 * chains). War Colt's Rally grant counts the Beasts played this turn (2026-12-11); Fetch's Treat Bag repeats per Beast
 * played this turn; the three Quest minions print no counter (the Quest tally under the minion shows it).
 */
const base = { tier: 6, golden: false, spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0, spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0, undeadBuyAtk: 0, soulsmanGold: 0 };

describe('War Colt: the printed Rally grant is the current one', () => {
  it('helper: the lump (+2N/+2N) for N Beasts played this turn, printed at zero too, Gilded doubled', () => {
    const src = '**Rally:** give a **Beast** in your hand **+2/+2** permanently for every **Beast** you played this turn.';
    expect(warColtText('b2_warcolt', false, () => 0)).toBe(`${src} {{(+0/+0)}}`);
    expect(warColtText('b2_warcolt', false, (t) => (t === 'beast' ? 3 : 0))).toBe(`${src} {{(+6/+6)}}`);
    expect(warColtText('b2_warcolt', true, () => 3)).toBe(`${src.replace('+2/+2', '+4/+4')} {{(+12/+12)}}`);
    expect(warColtText('b2_cluck', false, () => 7), 'other cards fall through').toBeNull();
  });
  it('both chains: the run played ids (a Mech does not count), and a per-side map wins in combat', () => {
    expect(liveCardText('b2_warcolt', { ...base, playedThisTurn: ['nanobot'] }).text).toContain('{{(+0/+0)}}');
    expect(liveCardText('b2_warcolt', { ...base, playedThisTurn: ['b2_warcolt', 'pup', 'nanobot'] }).text).toContain('{{(+4/+4)}}');
    expect(liveCardText('b2_warcolt', { ...base, golden: true, playedThisTurn: 0, tribesPlayed: { beast: 4 } }).goldenText).toContain('{{(+16/+16)}}');
    const run = { ...createRun(3, 'warden', 'ascent', undefined, 'set5'), playedThisTurn: ['pup', 'pup', 'pup'] } as RunState;
    const view = liveBoardView({ uid: 'w', cardId: 'b2_warcolt', tribe: 'beast', attack: 3, health: 4, keywords: ['RL'], golden: false }, run);
    expect(view.text).toContain('{{(+6/+6)}}');
  });
});

describe('Fetch: Treat Bag prints how many times it lands right now', () => {
  it('helper: null with no Beast played this turn; (xN) folded into the Repeat sentence after', () => {
    expect(equipRepeatPerPlayedText('b2_fetch', false, () => 0)).toBeNull();
    expect(equipRepeatPerPlayedText('b2_fetch', false, (t) => (t === 'beast' ? 2 : 0))).toBe(
      '**Equip Treat Bag (1):** give a friendly **Beast** **+4/+3**. Repeat for every **Beast** you played this turn {{(×3)}}.');
    expect(equipRepeatPerPlayedText('b2_fetch', true, () => 1)).toContain('**+8/+6**');
    expect(equipRepeatPerPlayedText('b2_houndmaster', false, () => 3), 'other Equip cards fall through').toBeNull();
  });
  it('the card chain counts the run played ids (a Mech does not count), and a per-side map wins in combat', () => {
    expect(liveCardText('b2_fetch', { ...base, playedThisTurn: ['nanobot'] }).text).not.toContain('{{');
    expect(liveCardText('b2_fetch', { ...base, playedThisTurn: ['b2_fetch', 'pup', 'nanobot'] }).text).toContain('{{(×3)}}');
    expect(liveCardText('b2_fetch', { ...base, playedThisTurn: 0, tribesPlayed: { beast: 4 } }).text).toContain('{{(×5)}}');
  });
  it('the Equipment slot prints the same count', () => {
    const def = EQUIPMENT_INDEX['treat_bag']!;
    expect(equipmentText(def, 'plain')).toBe(def.text);
    expect(equipmentText(def, 'plain', { repeatPlays: 2 })).toBe('Give a friendly **Beast** **+4/+3**. Repeat for every **Beast** you played this turn **(×3)**.');
    expect(equipmentText(def, 'gilded', { repeatPlays: 1 })).toContain('**+8/+6**');
    expect(equipmentText(EQUIPMENT_INDEX['leash']!, 'plain', { repeatPlays: 5 }), 'only the Repeat shape').toBe(EQUIPMENT_INDEX['leash']!.text);
  });
});

describe('the Quest minions print no counter in their text (the tally carries it)', () => {
  it('Hibernator, Pack Mother and Silverback: no (n/N) in the text at any count, and a paid Quest says so', () => {
    const rows: [string, number, number][] = [['b2_hibernator', 4, 6], ['b2_packmother', 9, 15], ['b2_silverback', 3, 10]];
    for (const [id, progress, count] of rows) {
      const text = liveCardText(id, { ...base, minionQuestProgress: progress }).text;
      expect(text, id).not.toContain(`${progress}/${count}`);
      // Silverback is an Evolve minion since 2026-12-19 (R-EVOLVE-NOT-QUEST-01): "When ..., Evolve into Kong.", no Reward line.
      expect(text, id).toContain(id === 'b2_silverback' ? '**Evolve** into **Kong**' : '**Reward:**');
    }
    expect(liveCardText('b2_hibernator', { ...base, minionQuestProgress: 6, minionQuestDone: true }).text).toBe('**Quest:** complete.');
  });
});
