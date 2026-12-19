/** Ancient trigger proc cases, group 6 (R-FX-ANCIENT-PROC-01): see `ancientProcs.test.ts`. Cindara (owner 2026-12-05). */
import { CARD_INDEX } from '@game/content';
import { body, fight, foes, pickedRun, shopProcsOver, type ProcCase } from './ancientProcs.testkit';

const plain = (c: (typeof CARD_INDEX)[string]) => !!c && !c.spell && !c.ruby && !c.token && c.effects.length === 0 && c.keywords.length === 0 && !c.universalTribe;
const NEUTRALS = Object.values(CARD_INDEX).filter((c) => plain(c) && c.tribe === 'neutral' && !c.tribe2 && !c.henchman).map((c) => c.id);
const N = (i: number): string => NEUTRALS[i % NEUTRALS.length]!;
/** Four 1/1s: their deaths fill Hoard's Avenge (4) exactly once against a foe that kills everything. */
const four = () => [0, 1, 2, 3].map((i) => body(`b${i}`, N(i), { attack: 1, health: 1 }));
const KILLER = (wave: number) => foes(wave, 50, 500, 1);

export const CASES: ProcCase[] = [
  {
    hero: 'cindara', ancient: 'death', phase: 'combat', fires: 1, note: 'the first Whelp to die rises once; the risen one dying does not rise again',
    run: () => { const s = pickedRun('cindara', 'death', { board: four() }); return fight(s, KILLER(s.wave)).procs; },
  },
  {
    hero: 'cindara', ancient: 'fortune', phase: 'combat', fires: 1, note: 'one Hoard Whelp summoned: one Gold banked',
    run: () => { const s = pickedRun('cindara', 'fortune', { board: four() }); return fight(s, KILLER(s.wave)).procs; },
  },
  {
    hero: 'cindara', ancient: 'fortune', phase: 'shop', fires: 1, note: 'a Cindara Whelp played from hand is a Whelp summoned',
    run: () => shopProcsOver(pickedRun('cindara', 'fortune', { board: [], hand: [body('h1', 'cindarawhelp')] }), [{ type: 'play', uid: 'h1' }]).procs,
  },
  {
    hero: 'cindara', ancient: 'war', phase: 'combat', fires: 1, note: 'one Hoard fire, buffing every Dragon',
    run: () => { const s = pickedRun('cindara', 'war', { board: four() }); return fight(s, KILLER(s.wave)).procs; },
  },
  {
    hero: 'cindara', ancient: 'genesis', phase: 'combat', fires: 1, note: 'only the first Hoard fire of the fight hands out a Whelp',
    run: () => { const s = pickedRun('cindara', 'genesis', { board: four() }); return fight(s, KILLER(s.wave)).procs; },
  },
  {
    hero: 'cindara', ancient: 'time', phase: 'combat', fires: 1, note: 'Start of Combat: Hoard fires once',
    run: () => { const s = pickedRun('cindara', 'time', { board: [body('a', N(0), { health: 50 })] }); return fight(s).procs; },
  },
  {
    hero: 'cindara', ancient: 'bonds', phase: 'combat', fires: 1, note: 'one Hoard fire at +4/+4',
    run: () => { const s = pickedRun('cindara', 'bonds', { board: four() }); return fight(s, KILLER(s.wave)).procs; },
  },
];
