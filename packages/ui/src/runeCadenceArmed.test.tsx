/**
 * A RUNE TURN CADENCE ARMS THE TURN BEFORE IT PAYS (owner report 2026-12-04, R-RUNE-CADENCE-ARMED-01): "the voss here
 * lit up correctly - the rune didnt. the rune is not 'arming' to signal that they'll get the card next turn ... the bar
 * at the bottom could say 'Next turn' and 'In 2 turns' as well."
 *
 * A rune cadence pays at the START of a turn, so in the Shop its countdown never reaches 0: the pips used to stay empty
 * on the turn before the payout and never glowed. Now the countdown is flagged `atStart`, it arms (all pips lit, the
 * gold pulse) at turnsLeft 1, and the tooltip footer reads the countdown in words instead of "0/2".
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRun, reduce, runeTurnCountdown, type RunState } from '@game/sim';
import { RuneTipBody, runeTipLines } from './runeTipBody';
import { TurnPips, turnPipModel } from './TurnPips';

const MUCK = 'rune_muckbroker';

const owned = (): RunState => reduce(
  { ...createRun(3, 'runesmith'), wave: 5, tier: 4, phase: 'recruit', embers: 40, runeforgeOffer: [MUCK] } as RunState,
  { type: 'buyRune', index: 0 },
) as RunState;

const withTick = (run: RunState, tick: number): RunState => ({
  ...run,
  runeCadenceGrants: run.runeCadenceGrants!.map((g) => (g.sourceId === MUCK ? { ...g, tick } : g)),
});

describe('Muckbroker arms the turn before it pays', () => {
  it('buying it starts the 2-turn wait: not armed, "In 2 turns"', () => {
    const run = owned();
    const cd = runeTurnCountdown(run, MUCK)!;
    expect(cd).toEqual({ period: 2, turnsLeft: 2, atStart: true });
    const m = turnPipModel(cd);
    expect(m.ready).toBe(false);
    expect(m.filled).toBe(0);
    expect(m.words).toBe('In 2 turns');
  });

  it('the turn before the payout: armed, every pip lit, "Next turn"', () => {
    const run = withTick(owned(), 1);
    const cd = runeTurnCountdown(run, MUCK)!;
    expect(cd.turnsLeft).toBe(1);
    const m = turnPipModel(cd);
    expect(m.ready).toBe(true);
    expect(m.filled).toBe(m.shown);
    expect(m.words).toBe('Next turn');
    expect(renderToStaticMarkup(<TurnPips countdown={cd} />)).toContain('turnpips ready');
  });

  it('the tooltip footer reads the countdown in words, never "0/2"', () => {
    const fresh = owned();
    expect(runeTipLines(MUCK, { run: fresh })!.counter).toBeNull();
    expect(runeTipLines(MUCK, { run: fresh })!.countdown).toEqual({ period: 2, turnsLeft: 2, atStart: true });
    const early = renderToStaticMarkup(<RuneTipBody runeId={MUCK} src={{ run: fresh }} />);
    expect(early).toContain('In 2 turns');
    expect(early).not.toContain('0/2');
    const armed = renderToStaticMarkup(<RuneTipBody runeId={MUCK} src={{ run: withTick(fresh, 1) }} />);
    expect(armed).toContain('Next turn');
    expect(armed).toContain('hptip-foot ready');
  });

  it('a 3-turn start-of-turn wait reads empty, one lit, then all lit and pulsing', () => {
    const at = (turnsLeft: number) => turnPipModel({ period: 3, turnsLeft, atStart: true });
    expect([3, 2, 1].map((t) => [at(t).filled, at(t).ready])).toEqual([[0, false], [1, false], [2, true]]);
    expect([3, 2, 1].map((t) => at(t).words)).toEqual(['In 3 turns', 'In 2 turns', 'Next turn']);
  });

  it('an End of Turn countdown (Voss, hero powers) is unchanged: ready only at 0', () => {
    expect(turnPipModel({ period: 2, turnsLeft: 1 }).ready).toBe(false);
    expect(turnPipModel({ period: 2, turnsLeft: 0 }).ready).toBe(true);
    expect(turnPipModel({ period: 2, turnsLeft: 0 }).words).toBe('This turn');
  });
});
