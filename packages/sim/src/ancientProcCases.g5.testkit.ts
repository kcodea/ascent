/** Ancient trigger proc cases, group 5 (R-FX-ANCIENT-PROC-01): see `ancientProcs.test.ts`. Rossler (owner 2026-12-03). */
import { CARD_INDEX } from '@game/content';
import type { RunState } from './index';
import { body, eotAncientBeats, fight, foes, pickedRun, shopProcsOver, type ProcCase } from './ancientProcs.testkit';

const plain = (c: (typeof CARD_INDEX)[string]) => !!c && !c.spell && !c.ruby && !c.token && c.effects.length === 0 && c.keywords.length === 0 && !c.universalTribe;
const NEUTRALS = Object.values(CARD_INDEX).filter((c) => plain(c) && c.tribe === 'neutral' && !c.tribe2 && !c.henchman).map((c) => c.id);
const N = (i: number): string => NEUTRALS[i % NEUTRALS.length]!;
const offer = (uid: string, cardId: string): RunState['shop'][number] => ({ uid, cardId } as RunState['shop'][number]);

export const CASES: ProcCase[] = [
  {
    hero: 'rossler', ancient: 'death', phase: 'combat', fires: 3, note: 'five enemy deaths, 3 times per combat (owner 2026-12-06): three gifts',
    run: () => fight(pickedRun('rossler', 'death', { board: [body('a', N(0), { attack: 5, health: 500 })] }), foes(1, 1, 1, 5)).procs,
  },
  {
    hero: 'rossler', ancient: 'fortune', phase: 'shop', fires: 2, note: 'three minion buys in one turn: only the first 2 give a spell (owner 2026-12-06)',
    run: () => shopProcsOver(pickedRun('rossler', 'fortune', { shop: [offer('s0', N(0)), offer('s1', N(1)), offer('s2', N(2))], board: [] }),
      [{ type: 'buy', uid: 's0' }, { type: 'buy', uid: 's1' }, { type: 'buy', uid: 's2' }]).procs,
  },
  {
    hero: 'rossler', ancient: 'war', phase: 'combat', fires: 1, note: 'Start of Combat Immune while attacking on the left-most',
    run: () => fight(pickedRun('rossler', 'war', { board: [body('a', N(0), { health: 50 }), body('b', N(1), { health: 50 })] })).procs,
  },
  {
    hero: 'rossler', ancient: 'genesis', phase: 'eot', fires: 1, note: 'the End-of-Turn exact copy of the top-Health Shop minion',
    run: () => eotAncientBeats(pickedRun('rossler', 'genesis', { shop: [offer('s0', N(0)), offer('s1', N(1))], discover: undefined, discoverQueue: [] } as Partial<RunState>)),
  },
  {
    hero: 'rossler', ancient: 'bonds', phase: 'combat', fires: 1, note: 'Start of Combat: the lowest-Health minion gives its stats away',
    run: () => fight(pickedRun('rossler', 'bonds', { board: [body('a', N(0), { health: 50 }), body('b', N(1), { health: 3 }), body('c', N(2), { health: 40 })] })).procs,
  },
];
