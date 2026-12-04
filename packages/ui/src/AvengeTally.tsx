/**
 * THE AVENGE TALLY (owner ask 2026-12-03, R-TEXT-AVENGE-TALLY-01: "for avenge - can we move to a tally look and have the
 * tally animate when it counts up?"). Every Avenge counter, a minion's and a hero power's, is ONE component: a tally
 * mark per friendly death the Avenge needs, on the same small dark plate as the cadence gem. Marks fill as deaths land
 * (counting UP); the last mark fires it and the tally resets.
 *
 * ANIMATION: a mark that turns on strokes in (scale + opacity, ~200 ms, one-shot CSS). Marks already lit when the tally
 * first shows (a mount, a Skip, a remount on another screen) do NOT animate: they land on the final state.
 * FIRING (owner 2026-12-03: "they should go back to empty after their poof/trigger, not stay filled til the next death"):
 * the death that fires lights the last mark and the tally flashes full (the poof), then it RESETS TO EMPTY right after,
 * whether the count reads N of N (a minion's meter holds N until the next death) or jumps straight back to 0 (a hero
 * Avenge). A tally that first shows already full (a Skip onto a firing beat) shows the post-reset empty state.
 *
 * LONG AVENGES: marks group in fives, the classic way: four strokes and a fifth that crosses them. Avenge (8) reads as a
 * crossed five and three strokes.
 *
 * The count comes from the engine's own tallies (`stepProgress`'s Avenge meter for a minion, `ancientAvengeTally` for
 * a hero), which the combat replay advances beat by beat; spectators and replays read the same values.
 */
import { memo, useEffect, useRef, useState } from 'react';

export const TALLY_GROUP = 5;
/** How long the "fired" full flash holds before the reset shows. */
export const TALLY_FLASH_MS = 380;

export interface TallyGroup { size: number; start: number }

/** The tally's groups of five (the last one shorter). Pure, for tests. */
export function tallyGroups(need: number): TallyGroup[] {
  const n = Math.max(1, Math.round(need));
  const out: TallyGroup[] = [];
  for (let start = 0; start < n; start += TALLY_GROUP) out.push({ size: Math.min(TALLY_GROUP, n - start), start });
  return out;
}

export interface AvengeTallyProps {
  /** Friendly deaths counted toward the next fire (0..need). */
  have: number;
  /** The Avenge (N). */
  need: number;
  /** Extra classes for the seat. */
  className?: string;
  /** Prefixed to the aria-label. */
  name?: string;
}

export const AvengeTally = memo(function AvengeTally({ have: rawHave, need: rawNeed, className, name }: AvengeTallyProps) {
  const need = Math.max(1, Math.round(rawNeed));
  const have = Math.min(need, Math.max(0, Math.round(rawHave)));
  // A full count means it fired: at rest that reads as the reset (empty).
  const rest = have === need ? 0 : have;
  // Marks lit when the tally first showed land without animating; the floor drops as marks turn off, so a refill animates.
  const settled = useRef(rest);
  if (rest < settled.current) settled.current = rest;
  // It fired: the count reached N (a minion's meter), or wrapped below where it was without showing N (a hero's). Decided
  // DURING render (the derive-from-props pattern), so the firing beat paints full in its first frame, never empty first.
  const [seen, setSeen] = useState(have);
  const [flash, setFlash] = useState(false);
  if (seen !== have) {
    setSeen(have);
    // A new death right after a fire ends the flash at once: the count it starts is the truth now.
    setFlash((have === need && seen !== need) || (have < seen && seen !== need));
  }
  useEffect(() => {
    if (!flash) return undefined;
    const t = window.setTimeout(() => setFlash(false), TALLY_FLASH_MS);
    return () => window.clearTimeout(t);
  }, [flash, have]);
  const shown = flash ? need : rest;
  const label = `Avenge ${rest} of ${need}, ${need - rest} more to fire`;
  return (
    <span
      className={`cplate avtally${shown === need ? ' full' : ''}${flash ? ' fired' : ''}${className ? ` ${className}` : ''}`}
      role="img" aria-label={name ? `${name}: ${label}` : label} data-have={have} data-need={need}
    >
      {tallyGroups(need).map((g) => (
        <span key={g.start} className={`avt-group${g.size === TALLY_GROUP ? ' five' : ''}`} aria-hidden="true">
          {Array.from({ length: g.size }, (_, k) => {
            const i = g.start + k;
            const on = i < shown;
            const cross = g.size === TALLY_GROUP && k === TALLY_GROUP - 1;
            return <span key={i} className={`avt-mark${cross ? ' cross' : ''}${on ? ' on' : ''}${on && i < settled.current && !flash ? ' still' : ''}`} />;
          })}
        </span>
      ))}
    </span>
  );
});
