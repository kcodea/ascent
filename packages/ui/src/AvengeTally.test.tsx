// @vitest-environment jsdom
/**
 * THE AVENGE TALLY (owner ask 2026-12-03, R-TEXT-AVENGE-TALLY-01). A real fight's event log, folded exactly as the arena
 * folds it, drives the tally one friendly death at a time: it counts UP, each new mark strokes in (the others stay put),
 * it reads full on the death that fires, then resets. A Skip (a fresh mount on the final frame) lands on the final
 * state with nothing animating. Long Avenges group in crossed fives. The hero Avenge reads the engine's own countdown.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type MinionSnapshot } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { ancientAvengeTally, ancientAvengeCountdown, createRun, enableAncients, reduce, ANCIENT_IDS, type RunState } from '@game/sim';
import { computeFrame } from './useCombatReplay';
import { stepProgress } from './cardText';
import { deferClashBuffs } from './choreo/clashOrder';
import { deferAvengeAfterSummons } from './choreo/avengeOrder';
import { AvengeTally, tallyGroups } from './AvengeTally';
import { mount, type Mounted } from './renderedText.mount';

const namesOf = (initial: { player: MinionSnapshot[]; enemy: MinionSnapshot[] }, events: CombatEvent[]): Map<string, string> => {
  const names = new Map<string, string>();
  for (const m of [...initial.player, ...initial.enemy]) names.set(m.uid, m.name);
  for (const e of events) if (e.type === 'summon') names.set(e.minion.uid, e.minion.name);
  return names;
};

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });
const marks = (): HTMLElement[] => [...ui!.container.querySelectorAll<HTMLElement>('.avt-mark')];
const lit = (): number => marks().filter((m) => m.classList.contains('on')).length;
const animating = (): number => marks().filter((m) => m.classList.contains('on') && !m.classList.contains('still')).length;

describe('a scripted fight: Kennelmaster, Avenge (3), counted from the event log', () => {
  const fodder: BoardMinion = { cardId: 'b2_elderhorn', attack: 1, health: 1 };
  const player: BoardMinion[] = [{ cardId: 'kennel', attack: 1, health: 60 }, fodder, fodder, fodder, fodder, fodder, fodder];
  const enemy: BoardMinion[] = [{ cardId: 'b2_elderhorn', attack: 1, health: 400 }];
  const r = simulate(player, enemy, makeRng(1), CARD_INDEX,
    combatSide({ tier: 6, tribes: ['beast', 'dragon', 'undead', 'mech', 'demon', 'kobold', 'dwarf'] }), combatSide({ tier: 1 }));
  const events = deferAvengeAfterSummons(deferClashBuffs(r.events));
  const names = namesOf(r.initial, events);
  const kennel = r.initial.player[0]!.uid;
  const deaths = events.map((_, i) => i).filter((i) => events[i]!.type === 'death' && (events[i] as { side?: string }).side === 'player' && (events[i] as { target?: string }).target !== kennel);
  const tallyAt = (i: number) => {
    const u = computeFrame(r.initial, events, i + 1, i, names).player.find((x) => x.uid === kennel)!;
    return stepProgress('kennel', { avengeSeen: u.avengeSeen })!;
  };

  it('the fight has at least four friendly deaths before the Kennelmaster falls', () => {
    expect(deaths.length).toBeGreaterThanOrEqual(4);
    expect(tallyAt(deaths[0]!).avenge).toBe(true);
  });

  it('counts up one mark per death, each new mark animating in, full on the third, then resets to one', () => {
    const want = [1, 2, 3, 1];
    for (let k = 0; k < 4; k++) {
      const sp = tallyAt(deaths[k]!);
      expect(sp.current, `death ${k + 1}`).toBe(want[k]);
      if (!ui) ui = mount(<AvengeTally have={sp.current} need={sp.total} />);
      else ui.render(<AvengeTally have={sp.current} need={sp.total} />);
      expect(marks()).toHaveLength(3);
      expect(lit(), `death ${k + 1}: lit`).toBe(want[k]);
      // The tally first shows on death 1 (that mark lands still); from then on each new mark strokes in as it lands.
      if (k === 1 || k === 2) {
        expect(marks()[want[k]! - 1]!.classList.contains('still'), `death ${k + 1}: the new mark animates`).toBe(false);
        if (k === 1) expect(marks()[0]!.classList.contains('still'), 'the first mark holds').toBe(true); // (the firing beat pops them all)
      }
      if (k === 2) expect(ui.container.querySelector('.avtally')!.classList.contains('full')).toBe(true);
    }
    expect(ui!.container.querySelector('.avtally')!.classList.contains('full')).toBe(false);
  });

  it('Skip: a fresh mount on the final frame lands on the final state, nothing animating', () => {
    const last = tallyAt(deaths[deaths.length - 1]!);
    ui = mount(<AvengeTally have={last.current} need={last.total} />);
    expect(lit()).toBe(last.current === last.total ? 0 : last.current); // a full count lands on the post-reset empty state
    expect(animating()).toBe(0);
  });
});

describe('the tally component', () => {
  it('a new mark animates; marks already lit when it first showed do not', () => {
    ui = mount(<AvengeTally have={2} need={4} />);
    expect([lit(), animating()]).toEqual([2, 0]);
    ui.render(<AvengeTally have={3} need={4} />);
    expect(lit()).toBe(3);
    expect(marks()[2]!.classList.contains('still')).toBe(false); // the new one strokes in
    expect(marks()[0]!.classList.contains('still')).toBe(true); // the old ones hold
  });
  it('the firing mark lands full (the poof), then the tally resets to EMPTY, not held until the next death', async () => {
    ui = mount(<AvengeTally have={2} need={3} />);
    ui.render(<AvengeTally have={3} need={3} />);
    expect(lit()).toBe(3);
    expect(ui.container.querySelector('.avtally')!.classList.contains('fired')).toBe(true);
    await new Promise((r) => setTimeout(r, 450));
    ui.render(<AvengeTally have={3} need={3} />);
    expect(lit()).toBe(0);
    expect(ui.container.querySelector('.avtally')!.getAttribute('aria-label')).toBe('Avenge 0 of 3, 3 more to fire');
    ui.render(<AvengeTally have={1} need={3} />); // the next death starts the new count
    expect(lit()).toBe(1);
  });
  it('a wrap that skips the full tally (a hero Avenge) flashes full, then resets', async () => {
    ui = mount(<AvengeTally have={2} need={3} />);
    ui.render(<AvengeTally have={0} need={3} />);
    expect(ui.container.querySelector('.avtally')!.classList.contains('fired')).toBe(true);
    expect(lit()).toBe(3);
    await new Promise((r) => setTimeout(r, 450));
    ui.render(<AvengeTally have={0} need={3} />);
    expect(lit()).toBe(0);
  });
  it('long Avenges group in crossed fives: Avenge (8) is a five and a three', () => {
    expect(tallyGroups(8)).toEqual([{ size: 5, start: 0 }, { size: 3, start: 5 }]);
    ui = mount(<AvengeTally have={6} need={8} name="Solaris" />);
    expect(ui.container.querySelectorAll('.avt-mark.cross')).toHaveLength(1);
    expect(ui.container.querySelector('.avtally')!.getAttribute('aria-label')).toBe('Solaris: Avenge 6 of 8, 2 more to fire');
    expect(ui.container.querySelector('[title]')).toBeNull();
  });
});

describe('the hero Avenge reads the engine countdown', () => {
  it('Hunch x Death: Avenge (4), counting up per friendly death and resetting as it fires', () => {
    let s = enableAncients({ ...createRun(7, 'hunch'), phase: 'recruit', hand: [] } as RunState);
    s = { ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: ['death', ...ANCIENT_IDS.filter((a) => a !== 'death').slice(0, 2)] } };
    s = reduce(s, { type: 'pickAncient', id: 'death' });
    expect(ancientAvengeCountdown(s, 0)).not.toBeNull();
    expect([0, 1, 2, 3, 4, 5].map((d) => ancientAvengeTally(s, d))).toEqual([
      { have: 0, need: 4 }, { have: 1, need: 4 }, { have: 2, need: 4 }, { have: 3, need: 4 }, { have: 0, need: 4 }, { have: 1, need: 4 },
    ]);
  });
});
