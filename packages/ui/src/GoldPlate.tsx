/**
 * THE GOLD PLATE (owner pick 2026-12-15, R-TEXT-GOLD-PLATE-01: "i like the meter and the coins should count down ...
 * the filling plate one"). Every "spend Gold" counter under a minion is this one component: the same small dark plate
 * as the Avenge tally and the cadence gem, which FILLS with gold from the left as Gold is spent, with ONE number on
 * the right: the Gold still to spend. No coin on the plate: the Spend medallion already sits on the card above it
 * (owner 2026-12-15). The number counts DOWN; the fill counts up.
 *
 * READY: when the Gold in hand is enough to finish it, the plate's rim turns gold and a static glow shows (no loop).
 * FIRING: the spend that fills it shows the plate full for a moment (a one-shot flash), then it resets to empty with
 * the full count to go. A plate that first shows already full (a remount) shows the reset.
 *
 * Perf: the fill is one layer scaled on X (transform only, a short one-shot transition). Nothing loops.
 * The counts come from the engine's own meters (`stepProgress`'s Gold branches: `goldTick`, `goldSpentTurn`).
 */
import { memo, useEffect, useState } from 'react';

/** How long the "fired" full flash holds before the reset shows. */
export const GOLD_FLASH_MS = 380;

export interface GoldPlateModel { rest: number; left: number; fill: number; ready: boolean; label: string }

/** What the plate reads at rest. Pure, for tests. A full meter means it fired: at rest that is the reset (empty). */
export function goldPlateModel(rawHave: number, rawNeed: number, held?: number): GoldPlateModel {
  const need = Math.max(1, Math.round(rawNeed));
  const have = Math.min(need, Math.max(0, Math.round(rawHave)));
  const rest = have === need ? 0 : have;
  const left = need - rest;
  const ready = held !== undefined && held >= left;
  return { rest, left, fill: rest / need, ready, label: `${left} more Gold to spend, ${rest} of ${need} spent` };
}

export interface GoldPlateProps {
  /** Gold counted toward the next fire (0..need). */
  have: number;
  /** Gold each fire takes. */
  need: number;
  /** Gold in hand right now. Left out where it is not known: then the plate never shows ready. */
  held?: number;
  /** Prefixed to the aria-label. */
  name?: string;
}

export const GoldPlate = memo(function GoldPlate({ have: rawHave, need: rawNeed, held, name }: GoldPlateProps) {
  const need = Math.max(1, Math.round(rawNeed));
  const have = Math.min(need, Math.max(0, Math.round(rawHave)));
  const m = goldPlateModel(have, need, held);
  // It fired: the count reached N on this spend. Decided DURING render (the AvengeTally pattern), so the firing spend
  // paints full in its first frame. A mount that is already full does not flash.
  const [seen, setSeen] = useState(have);
  const [flash, setFlash] = useState(false);
  if (seen !== have) {
    setSeen(have);
    setFlash(have === need && seen !== need);
  }
  useEffect(() => {
    if (!flash) return undefined;
    const t = window.setTimeout(() => setFlash(false), GOLD_FLASH_MS);
    return () => window.clearTimeout(t);
  }, [flash, have]);
  const fill = flash ? 1 : m.fill;
  return (
    <span
      className={`cplate goldplate${m.ready && !flash ? ' ready' : ''}${flash ? ' fired' : ''}`}
      role="img" aria-label={name ? `${name}: ${m.label}` : m.label} data-left={m.left} data-need={need}
    >
      <span className="gp-clip" aria-hidden="true"><span className="gp-fill" style={{ transform: `scaleX(${fill})` }} /></span>
      <span className="gp-num" aria-hidden="true">{flash ? 0 : m.left}</span>
    </span>
  );
});
