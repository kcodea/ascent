/**
 * TURN PIPS: the one turn-countdown badge (owner ask 2026-12-03, R-TEXT-TURN-PIPS-01: "i want to clean up our 'xt'
 * pills ... much more clear when things are going to open, same with minions that count down, like Voss").
 *
 * One pip per turn of the wait. The first turn of the wait shows every pip EMPTY, each later turn lights one more, and
 * the turn it fires lights them ALL and the row pulses gold (owner 2026-12-03: "empty, then 1 full, then 2 full and
 * pulsing"). So a 2-turn wait reads empty, then full and pulsing; a 3-turn wait reads empty, 1, then all 3 pulsing.
 *
 * The numbers are NEVER worked out here: the caller passes a `TurnCountdown` from @game/sim (`heroPowerTurnCountdown`,
 * `endOfTurnCadenceCountdown`, `runeTurnCountdown`, `questRepeatCountdown`, ...), the same helpers the engine fires on.
 * To adopt it for a new badge: get a `TurnCountdown` from the engine, render `<TurnPips countdown={c} />`.
 *
 * LONG WAITS: more than `PIP_CAP` (6) turns would be a row too long to count at a glance. Then the row draws the LAST
 * six turns of the wait, and while the row is still all empty a small number in front says how many turns are left.
 *
 * Perf: the ready glow is a STATIC shadow on a layer whose OPACITY breathes (the `kwglow` rule). Nothing else loops.
 */
import { memo } from 'react';
import type { TurnCountdown } from '@game/sim';

/** The most pips a row draws. A longer wait shows its last six pips plus a turns-left number. */
export const PIP_CAP = 6;

export interface TurnPipModel {
  /** Pips drawn: one per turn spent WAITING (the period minus the firing turn), capped at `PIP_CAP`. */
  shown: number;
  /** Pips lit. */
  filled: number;
  /** It fires (or opens) at the end of this turn: every pip lit, the pulse on. */
  ready: boolean;
  /** The small turns-left number in front of a capped row while it is still empty, else null. */
  more: number | null;
  /** The full wait, uncapped. */
  period: number;
  turnsLeft: number;
  /** The words, from the same numbers as the pips: "This turn", "Next turn", "In 3 turns". */
  words: string;
  /** The accessible reading, e.g. "Second Hand: 1 of 2, fires next turn". */
  label: string;
}

const turns = (n: number): string => `${n} turn${n === 1 ? '' : 's'}`;

/**
 * The pure reading of a countdown: what to draw and what to say. THE ONE place pips and words come from, so they can
 * never disagree. One pip per WAITING turn: a 3-turn power draws 2 pips and reads empty, then 1 of 2 ("Next turn"),
 * then both lit and pulsing ("This turn"); a 2-turn power draws 1 pip: empty, then lit and pulsing (owner 2026-12-03:
 * "empty, then 1 full, then 2 full and pulsing").
 */
export function turnPipModel(c: TurnCountdown, verb = 'opens'): TurnPipModel {
  const period = Math.max(1, Math.round(c.period));
  const turnsLeft = Math.min(period, Math.max(0, Math.round(c.turnsLeft)));
  // A START-of-turn payout (a rune cadence) is ARMED the turn before it pays: this turn's end is all that is left, so
  // it lights and pulses at turnsLeft 1, as Voss does on his firing turn (R-RUNE-CADENCE-ARMED-01). `lead` is the
  // turns still to wait before it arms.
  const lead = c.atStart ? Math.max(0, turnsLeft - 1) : turnsLeft;
  const ready = lead === 0;
  const waiting = Math.max(1, period - 1);
  const shown = Math.min(waiting, PIP_CAP);
  const filled = ready ? shown : Math.max(0, shown - lead);
  const more = !ready && waiting > shown && filled === 0 ? turnsLeft : null;
  const when = turnsLeft === 0 ? 'this turn' : turnsLeft === 1 ? 'next turn' : `in ${turns(turnsLeft)}`;
  const words = when.charAt(0).toUpperCase() + when.slice(1);
  const label = `${filled} of ${shown}, ${verb} ${when}`;
  return { shown, filled, ready, more, period, turnsLeft, words, label };
}

export interface TurnPipsProps {
  countdown: TurnCountdown;
  /** Extra classes for the seat (`hpb-tally hpb-pips` on a hero power, `stepcounter` on a minion, ...). */
  className?: string;
  /** What it does when the wait ends, for the aria-label ("opens", "fires", "pays out"). */
  verb?: string;
  /** Prefixed to the aria-label, e.g. the power's name. */
  name?: string;
}

/** The pips row. Memo'd on the two numbers so a parent re-render that changes nothing never touches it. */
export const TurnPips = memo(function TurnPips({ countdown, className, verb, name }: TurnPipsProps) {
  const m = turnPipModel(countdown, verb);
  const pips: JSX.Element[] = [];
  for (let i = 0; i < m.shown; i++) pips.push(<span key={i} className={`tpip${i < m.filled ? ' on' : ''}`} />);
  return (
    <span
      className={`turnpips${m.ready ? ' ready' : ''}${className ? ` ${className}` : ''}`}
      role="img"
      aria-label={name ? `${name}: ${m.label}` : m.label}
      data-period={m.period}
      data-left={m.turnsLeft}
    >
      {m.more != null && <span className="tpip-more" aria-hidden="true">{m.more}</span>}
      <span className="tpip-row" aria-hidden="true">{pips}</span>
    </span>
  );
}, (a, b) => a.countdown.period === b.countdown.period && a.countdown.turnsLeft === b.countdown.turnsLeft
  && a.countdown.atStart === b.countdown.atStart && a.className === b.className && a.verb === b.verb && a.name === b.name);

/**
 * THE MINION CADENCE GEM (owner 2026-12-03: "the voss style counters need a back plate ... may be his pill is just 1 and
 * it's either grey or filled and golden when it's going to trigger and slowly pulses"). An End of Turn cadence minion
 * (Bellringer Voss, Frontdrake, Money Maker, Stonehorn Archivist) wears ONE gem on a small dark plate under its
 * medallion: grey on a turn it does not fire, gold with a slow pulse on the turn it fires. The card text still states
 * the cadence and the turns left. Same countdown as the pips (`endOfTurnCadenceCountdown`), so it lights exactly when
 * the engine fires. The pulse is a static glow whose OPACITY breathes (`kwglow`).
 */
export const CadenceGem = memo(function CadenceGem({ countdown, name }: { countdown: TurnCountdown; name?: string }) {
  const m = turnPipModel(countdown, 'fires');
  return (
    <span className={`cplate cadgem${m.ready ? ' ready' : ''}`} role="img" aria-label={name ? `${name}: ${m.label}` : m.label} data-left={m.turnsLeft}>
      <span className="cadgem-gem" />
    </span>
  );
}, (a, b) => a.countdown.period === b.countdown.period && a.countdown.turnsLeft === b.countdown.turnsLeft && a.countdown.atStart === b.countdown.atStart && a.name === b.name);
