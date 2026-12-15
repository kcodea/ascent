// @vitest-environment jsdom
/**
 * A GRANTED SUMMON ECHO IS SHOWN (owner report 2026-12-01, R-TEXT-GRANTED-ECHO-01): "this sea urchin has the echo summon a
 * baby t rex from beetle - it needs this shown, like its mechanic icon should be echo here and should show it in text".
 *
 * A Runic Beetle grafts "Echo: summon a T-Rex Baby with Taunt" onto a friendly Beast (`grantedEffects` in the Shop). The
 * body prints it as a blue note on BOTH text chains (`liveCardText` via `instView`, and the combat `Unit`), and the
 * grafted Echo takes the medallion over the printed badge. Pinned off a REAL Choose One play, not a hand-built graft.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { combatSide, makeRng, simulate, type BoardMinion, type CardDef, type MinionSnapshot } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from '@game/sim';
import type { CardView } from './Card';
import { instView } from './instView';
import { resolveMech } from './mechIcon';
import { mechMedallionSrc } from './mechMedallion';
import { grantedTriggersOfSnapshot } from './grantedTriggers';
import { Unit } from './Unit';
import { useGame } from './store';
import { mount } from './renderedText.mount';

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const step = (s: RunState, a: Action): RunState => reduce(s, a) as RunState;
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, 'warden', 'ascent', undefined, 'set5'), phase: 'recruit', embers: 40, tier: 6, hand: [], board: [], shop: [], ...over } as RunState);

/** Runic Beetle's second branch is Flurry and +3 Attack again since 2026-12-11, so no shipped card grafts a summon Echo.
 *  This probe is the Beetle as it was (Echo branch second): the graft is still an engine rule and stays under test. */
const GRAFTER: CardDef = {
  ...CARD_INDEX['beetle']!, id: 'dbg_echo_beetle', name: 'Echo Beetle (probe)',
  chooseOne: [
    CARD_INDEX['beetle']!.chooseOne![0]!,
    { text: 'Give a friendly Beast **Echo:** summon a **T-Rex Baby** with **Taunt**.', goldenText: 'Give a friendly Beast **Echo:** summon a **Gilded T-Rex Baby** with **Taunt**.',
      effects: [{ on: 'onPlay', do: 'battlecryGrantSummonEcho', params: { tokenId: 'b2_trexbaby', count: 1, keyword: 'T' } }] },
  ],
};
CARD_INDEX[GRAFTER.id] = GRAFTER;

/** Play the Echo Beetle probe (Echo branch) onto `target`, `times` times; returns the target's board card. */
const beetled = (times = 1, golden = false, target = 'seaurchin'): BoardCard => {
  let s = run({ board: [body('t', target)] });
  for (let i = 0; i < times; i++) {
    s = { ...s, hand: [body(`rb${i}`, GRAFTER.id, { golden })] } as RunState;
    s = step(s, { type: 'play', uid: `rb${i}`, toIndex: s.board.length });
    s = step(s, { type: 'chooseOne', index: 1 } as Action);
    s = step(s, { type: 'battlecryTarget', targetUid: 't' } as Action);
  }
  return s.board.find((c) => c.uid === 't')!;
};
const gem = (v: CardView): string | undefined => resolveMech(v)?.id;
const NOTE = '[[Echo: Summon a T-Rex Baby with Taunt.]]';

describe('R-TEXT-GRANTED-ECHO-01: Shop / board / hand text', () => {
  it('a Sea Urchin a Beetle gave the Echo prints it, after its own Shout', () => {
    const urchin = beetled();
    expect(urchin.grantedEffects?.length).toBe(1);
    const text = instView(urchin, 6).text ?? '';
    expect(text).toContain(NOTE);
    expect(text.indexOf(CARD_INDEX['seaurchin']!.text)).toBe(0);
  });

  it('a Gilded Beetle\'s graft names the Gilded token', () => {
    expect(instView(beetled(1, true), 6).text).toContain('[[Echo: Summon a Gilded T-Rex Baby with Taunt.]]');
  });

  it('two Beetles on one body print one note with (x2)', () => {
    const text = instView(beetled(2), 6).text ?? '';
    expect(text).toContain('[[Echo: Summon a T-Rex Baby with Taunt (x2).]]');
    expect(text.split('[[Echo:').length - 1).toBe(1);
  });

  it('different grafted Echoes each print', () => {
    const plain = beetled();
    const gilded = { ...plain.grantedEffects![0]!, params: { ...plain.grantedEffects![0]!.params, goldenTokens: 'always' } };
    const text = instView({ ...plain, grantedEffects: [...plain.grantedEffects!, gilded] }, 6).text ?? '';
    expect(text).toContain(NOTE);
    expect(text).toContain('[[Echo: Summon a Gilded T-Rex Baby with Taunt.]]');
  });

  it('an Echo-stripped copy prints no note and wears no Echo gem', () => {
    const stripped = { ...beetled(), echoStripped: true };
    expect(instView(stripped, 6).text).not.toContain('[[Echo:');
    expect(gem(instView(stripped, 6))).toBe('shout');
  });

  it('cards with no grants, and a printed Echo with none, are unchanged', () => {
    expect(instView(body('u', 'seaurchin'), 6).text).toBe(CARD_INDEX['seaurchin']!.text);
    expect(instView(body('a', 'b2_armadiyo'), 6).text).not.toContain('[[');
    expect(gem(instView(body('a', 'b2_armadiyo'), 6))).toBe('echo');
  });
});

describe('R-TEXT-GRANTED-ECHO-01: the medallion', () => {
  it('the grafted Echo takes the gem over the printed Shout, and drops with the graft', () => {
    expect(gem(instView(body('u', 'seaurchin'), 6))).toBe('shout');
    expect(gem(instView(beetled(), 6))).toBe('echo');
    expect(gem(instView({ ...beetled(), grantedEffects: [] }, 6))).toBe('shout');
  });

  it('a Seed stack keeps the ordinary precedence, and a Watcher keeps its eye (R-MEDAL-GRANTED-01, R-MEDAL-EYE-01)', () => {
    expect(gem(instView(body('d', 'havendrake', { seedEchoes: 2 }), 2))).toBe('shout');
    expect(gem(instView({ ...body('j', 'dm_jumbo'), grantedEffects: beetled().grantedEffects }, 2))).toBe('watcher');
  });
});

describe('R-TEXT-GRANTED-ECHO-01: combat', () => {
  const fight = (urchin: BoardCard): MinionSnapshot => {
    const p = [{ cardId: 'seaurchin', attack: urchin.attack, health: urchin.health, keywords: [], golden: urchin.golden, grantedEffects: urchin.grantedEffects }] as unknown as BoardMinion[];
    const e = [{ cardId: 'sandbag', attack: 0, health: 5000, keywords: [] }] as unknown as BoardMinion[];
    return simulate(p, e, makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 })).initial.player[0]!;
  };

  it('the combat snapshot carries each graft, Gilded resolved', () => {
    expect(fight(beetled(2)).grantedEchoSummons).toEqual([
      { tokenId: 'b2_trexbaby', count: 1, keyword: 'T' }, { tokenId: 'b2_trexbaby', count: 1, keyword: 'T' }]);
    expect(fight(beetled(1, true)).grantedEchoSummons).toEqual([{ tokenId: 'b2_trexbaby', count: 1, gilded: true, keyword: 'T' }]);
    expect(fight(body('u', 'seaurchin')).grantedEchoSummons).toBeUndefined();
  });

  const m = mount(<div />);
  afterEach(() => { m.render(<div />); });
  const URCHIN = CARD_INDEX['seaurchin']!;
  const unitOf = (snap: MinionSnapshot) => ({
    uid: snap.uid, cardId: 'seaurchin', name: URCHIN.name, tribe: URCHIN.tribe, attack: URCHIN.attack, health: URCHIN.health,
    keywords: [], divineShield: false, alive: true, golden: false, summonBonus: 0, baseAttack: URCHIN.attack, baseHealth: URCHIN.health,
    grantedTriggers: snap.grantedTriggers, grantedEchoSummons: snap.grantedEchoSummons,
  });

  it('the combat Sea Urchin prints the Echo and wears the Echo gem; a plain one does neither', () => {
    act(() => { useGame.setState({ run: createRun(21, 'drakko') as RunState, compactCards: false }); });
    m.render(<Unit u={unitOf(fight(beetled()))} side="you" />);
    expect(m.container.querySelector('.desc')?.textContent).toContain('Echo: Summon a T-Rex Baby with Taunt.');
    expect(m.container.querySelector('.cgem .cgem-img')?.getAttribute('src')).toBe(mechMedallionSrc('echo'));
    m.render(<Unit u={unitOf(fight(body('u', 'seaurchin')))} side="you" />);
    expect(m.container.querySelector('.desc')?.textContent).not.toContain('T-Rex');
    expect(m.container.querySelector('.cgem .cgem-img')?.getAttribute('src')).toBe(mechMedallionSrc('shout'));
  });

  it('the snapshot medallion list marks the graft', () => {
    expect(grantedTriggersOfSnapshot({ grantedTriggers: fight(beetled()).grantedTriggers })).toEqual([{ on: 'onDeath', do: 'deathrattleSummon', graft: true }]);
  });
});
