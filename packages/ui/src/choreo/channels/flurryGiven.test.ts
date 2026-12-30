import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { CardDef } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from '@game/sim';
import { bindingFor } from '../bindings';
import { givesFlurry, playedFlurryGrants } from './flurryGiven';
import { KEYWORD_BEAMS } from '../../fx/keywordBeam';
import { getDef } from '../../fx/fxDefs';
import { holdFlurry, isFlurryHeld } from '../../fx/flurryHold';

/**
 * "ON FLURRY GIVEN" (R-FX-FLURRY-GIVEN-01, owner 2026-11-13): Runic Beetle sends its bound beam to the Beast it gives
 * Flurry, and Flurry from a spell, a hero power or a rune travels like Rise, Execute and Ward do.
 *
 * 2026-11-29 (owner card notes, every set): Runic Beetle's Flurry branch became "Echo: summon a T-Rex Baby with Taunt", so
 * no live minion gives Flurry through a targeted Shout today. The channel is still the rule for the next card that
 * does, so a probe card with Beetle's old branch keeps it under test. Beetle's `flurryGiven` binding is still on file.
 */
const GIVER: CardDef = {
  id: 'dbg_flurry_giver', name: 'Flurry Giver (probe)', tribe: 'beast', tier: 3, attack: 3, health: 1, keywords: [], target: 'friendly', targetTribe: 'beast', effects: [],
  chooseOne: [
    { text: 'Give a friendly Beast **Rise**.', effects: [{ on: 'onPlay', do: 'battlecryGrantKeyword', params: { keywords: ['R'] } }] },
    { text: 'Give a friendly Beast **Flurry**.', effects: [{ on: 'onPlay', do: 'battlecryGrantKeyword', params: { keywords: ['W'] } }] },
  ],
  text: '**Choose One:** give a friendly Beast **Rise**, or **Flurry**.',
};
CARD_INDEX[GIVER.id] = GIVER;

describe('which cards give Flurry', () => {
  it('a Choose One option that grants Flurry does (the probe and Runic Beetle); a Rise-only giver and a plain minion do not', () => {
    expect(givesFlurry(GIVER.id)).toBe(true);
    expect(givesFlurry('beetle'), 'its Flurry branch came back on 2026-12-11').toBe(true);
    expect(givesFlurry('mumi')).toBe(false);
    expect(givesFlurry('trainingdummy')).toBe(false);
    expect(givesFlurry(null)).toBe(false);
  });
  it('Beetle is bound to the beam, and the beam and its sounds are in the library', () => {
    expect(bindingFor('beetle', 'flurryGiven')?.def).toBe('flurry-beam');
    expect(KEYWORD_BEAMS.W).toEqual({ def: 'flurry-beam', launchSfx: 'sfx-flurry-whoosh', landSfx: 'sfx-flurry-swings' });
    for (const id of ['flurry-beam', 'sfx-flurry-whoosh', 'sfx-flurry-swings']) expect(getDef(id), id).toBeDefined();
  });
});

describe('a Flurry given by a minion PLAYED mid-turn', () => {
  const bc = (uid: string, cardId: string): BoardCard => {
    const d = CARD_INDEX[cardId]!;
    return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false } as BoardCard;
  };
  it('a REAL play through the plain reducer: play the giver, pick Flurry, target a Beast', () => {
    let run = { ...createRun(5, 'warden', 'ascent'), phase: 'recruit', embers: 30, hand: [bc('p', GIVER.id)], board: [bc('t', 'b2_beev'), bc('t2', 'b2_beev')] } as unknown as RunState;
    for (const action of [{ type: 'play', uid: 'p' }, { type: 'chooseOne', index: 1 }]) run = reduce(run, action as never);
    const before = new Map(run.board.map((c) => [c.uid, c.keywords.includes('W')]));
    run = reduce(run, { type: 'battlecryTarget', targetUid: 't' } as never);
    expect(playedFlurryGrants(before, run.board)).toEqual([{ cardId: GIVER.id, source: 'p', target: 't' }]);
  });
  it('the Rise option, or no fresh giver, is not a Flurry grant', () => {
    const card = (uid: string, cardId: string, keywords: string[] = []) => ({ uid, cardId, keywords });
    const prev = new Map([['t', false]]);
    expect(playedFlurryGrants(prev, [card('t', 'b2_beev', ['R']), card('p', GIVER.id)])).toEqual([]);
    expect(playedFlurryGrants(prev, [card('t', 'b2_beev', ['W'])])).toEqual([]);
  });
});

describe('the call sites', () => {
  const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8');
  it('the Shop launches the bound beam from the played minion and claims its buff tendril', () => {
    const recruit = read('../../Recruit.tsx');
    expect(recruit).toContain("if (b && launchKeywordBeam('W', giver, g.target, { def: b.def, gain: b.gain, launchAt: fallLeadMs(), later: shopTimeout })) { claimedW.add(g.target); pairs.push(`${g.source}|${g.target}`); }");
    expect(recruit).toContain("if (prevW!.get(c.uid) === false && has(c, 'W') && !claimedW.has(c.uid)) gains.push('W');");
    expect(recruit).toContain("keyword === 'R' || keyword === 'V' || keyword === 'DS' || keyword === 'W'");
  });
  it('the card hides a held Flurry, and the hold releases', () => {
    expect(read('../../Card.tsx')).toContain("card.keywords.includes('W') && !flurryHeld && <FlurryAura />");
    holdFlurry('f1', 500);
    expect(isFlurryHeld('f1')).toBe(true);
    holdFlurry('f1', 0);
    expect(isFlurryHeld('f1')).toBe(false);
  });
});
