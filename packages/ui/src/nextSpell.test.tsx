/**
 * R-TEXT-NEXT-SPELL-01: every rune, Equipment and minion that casts or copies a spell you already cast shows WHICH spell,
 * before it pays. Runes and Equipment print "Now: ..." with the spell's picture; minions show its card on hover.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CARD_INDEX, EQUIPMENT_INDEX, RUNE_INDEX } from '@game/content';
import { createRun, type RunState } from '@game/sim';
import { copyCastSpellText } from './cardText';
import { equipmentNextSpell, nextSpellIdsForCard } from './nextSpell';
import { RuneTipBody, runeTipLines } from './runeTipBody';

const run = (o: Partial<RunState> = {}): RunState => ({ ...createRun(3, 'runesmith'), ...o }) as RunState;

describe('R-TEXT-NEXT-SPELL-01: the spell it will cast', () => {
  it('Recollection (Equipment) names the last Shop spell, twice when Gilded, and says when it has none', () => {
    const eq = EQUIPMENT_INDEX['recollection']!;
    const r = run({ lastSpellThisTurnId: 'growth' });
    expect(equipmentNextSpell(r, eq, 'plain')).toEqual({ text: 'Now: a copy of Growth', cardId: 'growth' });
    expect(equipmentNextSpell(r, eq, 'gilded')!.text).toBe('Now: 2 copies of Growth');
    expect(equipmentNextSpell(run(), eq, 'plain')).toEqual({ text: 'Now: no Shop spell cast yet this turn' });
    expect(equipmentNextSpell(run({ lastSpellThisTurnId: 'sp_tuneup' }), eq, 'plain')!.text).toBe("Now: nothing. Tune-Up can't be copied");
    expect(equipmentNextSpell(r, EQUIPMENT_INDEX['comet']!, 'plain')).toBeNull();
  });
  it('Recurrence and Recollection (runes) name the first Shop spell, with its picture', () => {
    const r = run({ firstSpellThisTurnId: 'growth' });
    expect(runeTipLines('rune_recurrence', { run: r })).toMatchObject({ liveLine: 'Now: casts Growth twice', liveCardId: 'growth' });
    expect(runeTipLines('rune_recollection', { run: r })).toMatchObject({ liveLine: 'Now: a copy of Growth', liveCardId: 'growth' });
    expect(runeTipLines('rune_recurrence', { run: run() })!.liveLine).toBe('Now: no Shop spell cast yet this turn');
    expect(runeTipLines('rune_recurrence', { live: null })!.liveLine).toBeNull(); // another seat that never recorded it
    expect(renderToStaticMarkup(<RuneTipBody runeId="rune_recurrence" src={{ run: r }} />)).toContain('nextspell-art');
  });
  it('Sequencing names the FIRST spell of the sequence and the spells left, on your rack and on another seat', () => {
    const r = run({ questFlags: { runeSequencing: true } as RunState['questFlags'], runeSequence: ['growth'] });
    expect(runeTipLines('rune_sequencing', { run: r })).toMatchObject({ liveLine: 'Now: a copy of Growth after 2 more different spells', liveCardId: 'growth' });
    expect(runeTipLines('rune_sequencing', { live: { sequence: ['growth', 'sp_tuneup'] } })!.liveLine).toBe('Now: a copy of Growth after 1 more different spell');
    expect(runeTipLines('rune_sequencing', { run: run({ questFlags: { runeSequencing: true } as RunState['questFlags'] }) })!.liveLine).toBeNull();
  });
  it('every rune that recasts or copies a remembered spell has a line', () => {
    const r = run({ firstSpellThisTurnId: 'growth', questFlags: { runeSequencing: true } as RunState['questFlags'], runeSequence: ['growth'] });
    const readers = Object.values(RUNE_INDEX).filter((d) => d.reward.kind === 'recurringEndOfTurn' && /FirstSpell$/.test(d.reward.effect));
    expect(readers.length).toBeGreaterThanOrEqual(2);
    for (const d of readers) expect(runeTipLines(d.id, { run: r })!.liveCardId, d.id).toBe('growth');
  });
  it('minions preview the spell their own effect reads', () => {
    const r = run({ lastSpellCastId: 'growth', lastSpellThisTurnId: 'sp_tuneup', firstSpellThisTurnId: 'growth', rememberedSpellIds: ['growth', 'sp_tuneup'] });
    expect(nextSpellIdsForCard(r, 'stewardofspells')).toEqual(['growth']);
    expect(nextSpellIdsForCard(r, 'sporebat')).toEqual(['growth']);
    expect(nextSpellIdsForCard(r, 'd2_spellvault')).toEqual(['growth']);
    expect(nextSpellIdsForCard(r, 'ce3_conductor')).toEqual(['growth']);
    expect(nextSpellIdsForCard(r, 'runesnout_archivist')).toEqual(['growth', 'sp_tuneup']);
    expect(nextSpellIdsForCard(r, 'd2_recaller')).toEqual([]); // Tune-Up is never copied
    expect(nextSpellIdsForCard({ ...r, lastSpellThisTurnId: 'growth' }, 'd2_recaller')).toEqual(['growth']);
    expect(nextSpellIdsForCard(r, 'n2_conductor')).toEqual([]);
  });
  it('Spellvault Drake never names Second Draft, which it never copies', () => {
    expect(copyCastSpellText('d2_spellvault', false, { firstThisTurn: CARD_INDEX['seconddraft']!.name })).toBeNull();
    expect(nextSpellIdsForCard(run({ firstSpellThisTurnId: 'seconddraft' }), 'd2_spellvault')).toEqual([]);
  });
});
