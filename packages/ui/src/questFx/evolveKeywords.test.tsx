// @vitest-environment jsdom
/**
 * AN EVOLVE'S NEW KEYWORDS WAIT FOR THE LANDING (owner 2026-11-30: "for vault lord (and others) when a minion evolves,
 * dont grant it the ward etc until the new minion plops down. he gained it before the animation played").
 *
 * The engine still evolves where it did (the Shop commit, End of Turn's resolution, combat's `ascend` at the start of
 * its beat); only what the card DRAWS waits. Before the edge-on swap the card is its old form with its old keywords;
 * between the swap and the landing it has the new face without the keywords the evolve added; on the landing frame they
 * appear. In every path: the Shop (a commit), End of Turn, combat on either side. A Ward gained any other way is
 * untouched, and a Skip / an unclaimed hold / a removed minion can never leave a keyword hidden.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent, type Keyword } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, settleMinionQuests, syncMinionQuests, type BoardCard, type RunState } from '@game/sim';
import { Unit } from '../Unit';
import { useGame } from '../store';
import { mount } from '../renderedText.mount';
import { computeFrame, type UnitFrame } from '../useCombatReplay';
import { claimEvolveSwap, evolveAddedKeywords, evolveSwapsHeld, releaseAllEvolveSwaps, releaseEvolveHold, releaseEvolveSwap } from './evolveHold';
import { questEvolveSource, resetQuestEvolveIndex } from './questFxConfig';
import { NO_EVOLVE_KW, evolveKeywordHold, heldEvolveKeywords, type QuestStamp } from './questRewardHold';

// A damage Quest (it completes in a fight) whose evolve ADDS Ward and Flurry; the old form already has Taunt.
const OLD: CardDef = {
  id: 'ek_old', name: 'Keyword Cub', tribe: 'beast', tier: 1, attack: 3, health: 50, keywords: ['T'], effects: [], token: true,
  text: '**Taunt.** **Quest:** this deals **6** damage. **Reward:** evolve.',
  quest: { goal: { kind: 'damageDealt', count: 6 }, reward: { kind: 'evolve', into: 'ek_new' } },
} as CardDef;
const NEW: CardDef = { id: 'ek_new', name: 'Keyword Bear', tribe: 'beast', tier: 1, attack: 3, health: 50, keywords: ['T', 'DS', 'W'], effects: [], token: true, text: 'The evolved form.' } as CardDef;
for (const c of [OLD, NEW]) CARD_INDEX[c.id] = c;
resetQuestEvolveIndex();

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { releaseAllEvolveSwaps(); vi.useRealTimers(); });

describe('combat: the new form\'s keywords show when it lands, on either side', () => {
  const m = mount(null);
  afterAll(() => m.unmount());
  const sides = ['you', 'foe'] as const;
  for (const side of sides) {
    it(`${side === 'you' ? 'player' : 'enemy'} side: old face and keywords, then the new face, then its Ward and Flurry on the landing`, () => {
      const quester = [{ cardId: 'ek_old', attack: 3, health: 50, keywords: ['T'], sourceUid: 'b1', minionQuestProgress: 0 } as BoardMinion];
      const bags = [{ cardId: 'sandbag', attack: 0, health: 400, keywords: [] } as BoardMinion];
      const fight = side === 'you' ? simulate(quester, bags, makeRng(5), CARD_INDEX) : simulate(bags, quester, makeRng(5), CARD_INDEX);
      const events = fight.events as CombatEvent[];
      const names = new Map<string, string>();
      const unitAt = (upto: number): UnitFrame => {
        const f = computeFrame(fight.initial, events, upto, upto, names);
        return (side === 'you' ? f.player : f.enemy).find((u) => u.cardId === 'ek_old' || u.cardId === 'ek_new')!;
      };
      const ascend = events.findIndex((e) => e.type === 'ascend') + 1;
      expect(ascend).toBeGreaterThan(0);
      const draw = (u: UnitFrame): void => {
        act(() => { useGame.setState({ run: createRun(7), compactCards: false }); });
        m.render(<Unit u={u} side={side} />);
      };
      const look = () => {
        const unit = m.container.querySelector('.unit')!, card = unit.querySelector('.card')!;
        return { face: unit.getAttribute('data-card'), ward: !!card.querySelector('.wardglass'), unitDs: unit.classList.contains('ds'), taunt: card.classList.contains('taunt'), flurry: card.classList.contains('flurrycard') };
      };
      m.render(null as unknown as JSX.Element);
      draw(unitAt(ascend - 1));
      expect(look()).toEqual({ face: 'ek_old', ward: false, unitDs: false, taunt: true, flurry: false });
      // The engine's ascend lands at the START of the evolve beat: the frame now carries Ward and Flurry. Not drawn.
      const evolved = unitAt(ascend);
      expect(evolved.keywords).toEqual(expect.arrayContaining(['DS', 'W']));
      expect(evolved.divineShield).toBe(true);
      draw(evolved);
      expect(look(), 'the charge: the old form, its own Taunt kept, nothing new').toEqual({ face: 'ek_old', ward: false, unitDs: false, taunt: true, flurry: false });
      const uid = evolved.uid;
      expect(claimEvolveSwap(uid)).toBe(true);
      act(() => { vi.advanceTimersByTime(5000); });
      expect(look().ward).toBe(false);
      act(() => { releaseEvolveSwap(uid); }); // the flip is edge-on
      expect(look(), 'after the swap: the new face, its keywords still held').toEqual({ face: 'ek_new', ward: false, unitDs: false, taunt: true, flurry: false });
      expect(evolveSwapsHeld()).toBe(1);
      act(() => { releaseEvolveHold(uid); }); // it lands
      expect(look(), 'the landing: Ward and Flurry appear').toEqual({ face: 'ek_new', ward: true, unitDs: true, taunt: true, flurry: true });
      expect(evolveSwapsHeld()).toBe(0);
    });
  }

  const frame = (cardId: string, keywords: Keyword[], ds: boolean): UnitFrame => ({
    uid: 'p9', cardId, name: CARD_INDEX[cardId]!.name, tribe: 'beast', attack: 3, health: 50, baseAttack: 3, baseHealth: 50, alive: true,
    keywords, golden: false, divineShield: ds, buffs: [], summonBonus: 0,
    ...(cardId === 'ek_old' ? { minionQuestProgress: 6 } : {}),
  } as unknown as UnitFrame);
  const show = (u: UnitFrame): boolean => {
    act(() => { useGame.setState({ run: createRun(7), compactCards: false }); });
    m.render(<Unit u={u} side="you" />);
    return !!m.container.querySelector('.wardglass');
  };

  it('two cards that share one evolved form (a Season 1 fork) both hold their old face (R-EVOLVE-ART-01)', () => {
    const pairs = Object.values(CARD_INDEX).flatMap((d) => (d.quest?.reward.kind === 'evolve' ? [[d.id, d.quest.reward.into] as const] : []));
    expect(pairs).toEqual(expect.arrayContaining([['s6_b2_silverback', 'b2_kong'], ['b2_silverback', 'b2_kong']]));
    const shown = (): string | null => m.container.querySelector('.unit')!.getAttribute('data-card');
    for (const [from, into] of pairs) {
      expect(questEvolveSource(into, from), from).toBe(from);
      m.render(null as unknown as JSX.Element);
      show(frame(from, [...CARD_INDEX[from]!.keywords], false));
      show(frame(into, [...CARD_INDEX[into]!.keywords], CARD_INDEX[into]!.keywords.includes('DS')));
      expect(shown(), `${from}: the old face until the flip is edge-on`).toBe(from);
      act(() => { releaseEvolveSwap('p9'); });
      expect(shown()).toBe(into);
    }
  });

  it('a Ward gained any other way (no evolve) is drawn at once', () => {
    m.render(null as unknown as JSX.Element);
    expect(show(frame('ek_new', ['T', 'W'], false))).toBe(false);
    expect(show(frame('ek_new', ['T', 'W', 'DS'], true))).toBe(true);
    expect(evolveSwapsHeld()).toBe(0);
  });

  it('unclaimed (a Skip or a seek past the cue), the face and the keywords both arrive by themselves', () => {
    m.render(null as unknown as JSX.Element);
    show(frame('ek_old', ['T'], false));
    expect(show(frame('ek_new', ['T', 'DS', 'W'], true))).toBe(false);
    act(() => { vi.advanceTimersByTime(200); });
    expect(m.container.querySelector('.unit')!.getAttribute('data-card')).toBe('ek_new');
    expect(m.container.querySelector('.wardglass')).not.toBeNull();
  });

  it('a minion removed mid-evolve leaves no hold behind', () => {
    m.render(null as unknown as JSX.Element);
    show(frame('ek_old', ['T'], false));
    show(frame('ek_new', ['T', 'DS', 'W'], true));
    claimEvolveSwap('p9');
    expect(evolveSwapsHeld()).toBe(1);
    m.render(null as unknown as JSX.Element); // it died / the fight ended
    expect(evolveSwapsHeld()).toBe(0);
  });

  it('a keyword the old form already drew is never hidden (only what the evolve ADDED waits)', () => {
    expect(evolveAddedKeywords(['T', 'DS'], ['T', 'DS', 'W'])).toEqual(['W']);
    expect(evolveAddedKeywords(['T'], ['T'])).toEqual([]);
  });
});

describe('the Shop: the keywords an evolve added are held until it lands', () => {
  /** Vault Guard (Taunt) one short of its Quest, then paid the way a Shop action pays it: it becomes Vault Lord (Taunt, Ward). */
  function paid(cardId: string): { before: RunState; after: RunState } {
    const def = CARD_INDEX[cardId]!;
    const card: BoardCard = { uid: 'q1', cardId, tribe: def.tribe, attack: def.attack, health: def.health, keywords: [...def.keywords] as Keyword[], golden: false };
    const s = { ...createRun(7, 'warden'), phase: 'recruit', board: [card], hand: [] } as RunState;
    syncMinionQuests(s);
    s.board[0]!.minionQuestProgress = def.quest!.goal.count;
    const before = structuredClone(s);
    settleMinionQuests(s, { shop: true, tripleReward: () => undefined });
    return { before, after: s };
  }

  it('Vault Guard to Vault Lord: the commit already has Ward, and the hold takes exactly the Ward off until the landing', () => {
    const { before, after } = paid('dw_vaultguard');
    const lord = after.board[0]!;
    expect(lord.cardId).toBe('dw_vaultlord');
    expect(lord.keywords).toContain('DS'); // the engine granted it at the commit (unchanged)
    const held = evolveKeywordHold(before.board, after.board, after.minionQuestFx!);
    expect(held.get('q1')).toEqual(['DS', 'RW']); // Taunt was already drawn, so it stays
    const stamp: QuestStamp = { seq: 1, list: after.minionQuestFx!, hold: { hand: new Set(), board: new Set(), shopBuff: null, maxGold: 0, discover: false }, swapped: new Set(), evolveKw: held, sot: false };
    expect(heldEvolveKeywords([stamp]).get('q1')).toEqual(['DS', 'RW']);
    // Swapped (the new face) but not landed: still held. Landed: the stamp's entry is gone.
    expect(heldEvolveKeywords([{ ...stamp, swapped: new Set(['q1']) }]).get('q1')).toEqual(['DS', 'RW']);
    expect(heldEvolveKeywords([{ ...stamp, evolveKw: NO_EVOLVE_KW }]).size).toBe(0);
    expect(heldEvolveKeywords([]).size).toBe(0);
  });

  it('every Quest evolve in the content: the hold is what the new form adds over the old (never one it already had)', () => {
    for (const def of Object.values(CARD_INDEX)) {
      const r = def.quest?.reward;
      if (r?.kind !== 'evolve' || def.id.startsWith('ek_')) continue;
      const { before, after } = paid(def.id);
      if (after.board[0]!.cardId !== r.into) continue; // a Quest that pays nothing from here
      const want = CARD_INDEX[r.into]!.keywords.filter((k) => !def.keywords.includes(k));
      expect(evolveKeywordHold(before.board, after.board, after.minionQuestFx!).get('q1') ?? [], def.id).toEqual(want);
    }
  });

  it('a card not on the board before (it evolved as it landed) falls back to the new form over the old', () => {
    const { after } = paid('dw_vaultguard');
    expect(evolveKeywordHold([], after.board, after.minionQuestFx!).get('q1')).toEqual(['DS', 'RW']);
  });

  it('Recruit wires it (source pins: no jsdom Recruit): the Shop strips held keywords, both Shop paths land them, End of Turn holds them aloft', () => {
    const R = readFileSync(join(__dirname, '..', 'Recruit.tsx'), 'utf8');
    // Shop commit (and a Start of Turn stamp): read against the board the player saw, stripped while held, released on landing.
    expect(R).toContain('const evolveKw = evolveKeywordHold([...was.board, ...was.hand], run.board, list);');
    expect(R).toContain('const m1: BoardCard = kwHeld ? { ...m0, keywords: m0.keywords.filter((k) => !kwHeld.includes(k)) } : m0;');
    expect(R).toContain('onEdge: swap, onLand: land, onDone: finish, locate });');
    // End of Turn: the swap shows the new face without its keywords; the landing adds them.
    expect(R).toContain('keywords: eotEvolveAloft.has(m.uid) ? m.keywords : [...new Set([...m.keywords, ...def.keywords])] as Keyword[]');
    expect(R).toContain('onEdge: swap, onLand: land, onDone: one });');
    expect(R).toContain('setEotEvolveAloft(EMPTY_UIDS);');
  });
});
