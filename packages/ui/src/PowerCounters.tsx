/**
 * THE ANCIENT'S COUNTERS on the hero power's header stack (owner 2026-12-03, R-HUD-POWER-COUNTERS-01: "rossler's hero
 * power will get separate counter/tally based on the hero power and ancient right? i think right now they fight").
 *
 * The header stack under the power's name pill holds an ordered list of counters, each tagged with its SOURCE. The
 * power's own come first in the name pill's navy and gold. The picked Ancient's come second, drawn by this component:
 * the same plate, its rim and text in the Ancient's own colour (`ancientVars`, the colour the tooltip title prints the
 * Ancient's name in) and a small dot of that colour on its corner, so the two sources can never be confused.
 *
 * Every value is the engine's (`ancientCounters` in @game/sim): a counter never shares a field with another source.
 * Kinds: `tally` (an Avenge, `AvengeTally`), `xy` (a Pummel's damage toward its next payout) and `uses` (a per-fight
 * budget, "2 left").
 *
 * To register a counter for a new hero or Ancient: add it to `ancientCounters` (an Ancient's) or to the power's own
 * readouts in StatusBar (the power's), never both.
 */
import { memo, type CSSProperties } from 'react';
import type { AncientCounter, AncientId } from '@game/sim';
import { ancientVars } from './ancients/ancientsConfig';
import { AvengeTally } from './AvengeTally';

export function ancientCounterText(c: AncientCounter): string | null {
  if (c.kind === 'xy') return `${c.now}/${c.of}`;
  if (c.kind === 'uses') return `${c.left} left`;
  return null;
}

export const AncientCounterView = memo(function AncientCounterView({ c, ancient, name }: { c: AncientCounter; ancient?: AncientId | null; name?: string }) {
  const style = ancient ? (ancientVars(ancient) as CSSProperties) : undefined;
  const label = c.id === 'heroQuest' ? `Quest ${c.now} of ${c.of}`
    : c.kind === 'xy' ? `Pummel ${c.now} of ${c.of} damage`
    : c.kind === 'uses' ? `${c.left} of ${c.max} left this ${c.per}`
    : null;
  return (
    <span className="hpc-anc" style={style} data-counter={c.id} data-source="ancient">
      {c.kind === 'tally'
        ? <AvengeTally have={c.have} need={c.need} name={name} className="hpc" />
        : <span className="cplate hpc hpc-text" role="img" aria-label={name ? `${name}: ${label}` : label ?? ''}>{ancientCounterText(c)}</span>}
    </span>
  );
}, (a, b) => a.ancient === b.ancient && a.name === b.name && a.c.id === b.c.id && JSON.stringify(a.c) === JSON.stringify(b.c));
