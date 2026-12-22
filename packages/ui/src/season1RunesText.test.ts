/** Season 1 runes and Symphony (R-S6-RUNE-RULES-01, R-S6-SYMPHONY-01, R-S6-FORK-RUNE-01): the live text and the badges. */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, RUNE_INDEX } from '@game/content';
import type { RunState } from '@game/sim';
import { stepProgress, playedTallyText, runeRewrittenText } from './cardText';
import { liveRuneText } from './runeText';
import { runeCombatTally, runeTally } from './runeTally';
import { artFor, equipmentArtFor, runeArt } from './art';
import { helpfulRefreshText } from './HelpfulRefreshLabel';

const TALLY = 's6_n_symphony_played';
describe('Season 1 runes, what the player reads', () => {
  it('Symphony prints what its Shout gives now, Gilded doubled', () => {
    expect(playedTallyText('s6_n_symphony', false, undefined)).toBeNull();
    expect(playedTallyText('s6_n_symphony', false, { [TALLY]: { attack: 4, health: 4 } })).toBe('**Shout:** give **3** minions of different types {{+6/+6}}. Improves for every Symphony played this game.');
    expect(playedTallyText('s6_n_symphony', true, { [TALLY]: { attack: 4, health: 4 } })).toContain('{{+12/+12}}');
    expect(playedTallyText('n2_conductor', false, { [TALLY]: { attack: 4, health: 4 } })).toBeNull();
  });
  it('Golden Handshake prints the next Gild', () => {
    const id = 's6_rune_golden_handshake';
    expect(liveRuneText(id, RUNE_INDEX[id]!.text, { handshake: 2 })).toBe('When you **Gild** a minion, give your minions **+9/+6** and improve this.');
    expect(liveRuneText(id, RUNE_INDEX[id]!.text, {})).toBe(RUNE_INDEX[id]!.text);
  });
  it('Devour Soul and Grevlin & Co. print what the runes change', () => {
    expect(runeRewrittenText('devour', CARD_INDEX['devour']!.text, { insatiability: 1 })).toBe('Devour a friendly minion and spit its stats onto {{2 random}} other friends.');
    expect(runeRewrittenText('dm_grevlin', CARD_INDEX['dm_grevlin']!.text, { grevlinInc: true })).toContain('{{Sell 2 minions}}');
    expect(stepProgress('dm_grevlin', { soldProgress: 1, grevlinInc: true })).toMatchObject({ current: 1, total: 2 });
    expect(stepProgress('dm_grevlin', { soldProgress: 1 })).toMatchObject({ current: 1, total: 3 });
  });
  it('badges: Trade-In counts to its free card, Echoed Arrival is once a turn, a fork keeps its base counter', () => {
    const run = (o: object): RunState => o as RunState;
    expect(runeTally(run({ runeTradeInSells: 3, soldThisTurn: ['a', 'b'] }), 's6_rune_trade_in')).toBe('2/3');
    expect(runeTally(run({ runeTradeInSells: 3, soldThisTurn: ['a', 'b', 'c'], tradeInFree: 1, nextCardFree: 1 }), 's6_rune_trade_in')).toBe('next card free');
    expect(runeTally(run({ runeEchoedArrival: { per: 1, tick: 2, firstEachTurn: true } }), 's6_rune_echoed_arrival')).toBe('1/1');
    const counting = run({ questFlags: { runeBodyCounting: true }, runeBodyCountTick: 4 });
    expect(runeTally(counting, 's6_rune_body_counting')).toBe('4/6');
    expect(runeTally(counting, 'rune_body_counting')).toBe('4/6');
    expect(runeTally(run({ questFlags: { runeWarmUp: true, runeRequiem: true } }), 's6_rune_warm_up')).toBeNull();
    expect(runeCombatTally('s6_rune_bulwark_line', 0, 0, 1, 2)).toBe('2/3');
    expect(runeCombatTally('s6_rune_grave_tithe', 0, 0, 1, 2)).toBeNull();
  });
  it('Smart Refreshes says what the Shop just did', () => {
    expect(helpfulRefreshText({ n: 1, kind: 'kin', tribe: 'dwarf' })).toBe('All Dwarves');
    expect(helpfulRefreshText({ n: 2, kind: 'blessed', bonus: 'ward' })).toBe('Ward for all');
    expect(helpfulRefreshText({ n: 3, kind: 'triple' })).toBe('A triple for you');
  });
  it('the rune reward minions, Engrave and their Equipment have their pictures', () => {
    for (const id of ['s6_n_everything', 's6_n_wick', 's6_n_ngin1', 's6_eldershrieker', 's6_recycler', 's6_sp_engrave']) expect(artFor(id), id).toBeTruthy();
    for (const id of ['s6_disperse', 's6_shriek', 's6_poop']) expect(equipmentArtFor(id), id).toBeTruthy();
  });
  it('the new runes have their pictures', () => {
    for (const x of ['everything', 'elder_shrieker', 'wick', 'ngin1', 'recycler', 'carved_fate', 's_tier_pot', 'carnegie_hall', 'aggressive', 'armored_hide', 'horned_up', 'fated', 'discoverability', 'insatiability', 'grevlin_inc', 'grim_fate', 'smart_refreshes']) expect(runeArt(`s6_rune_${x}`), x).toBeTruthy();
  });
});
