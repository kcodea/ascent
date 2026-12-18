/**
 * THE THREE COUNTER LOOKS (owner picks 2026-12-18, R-TEXT-COUNTER-LOOKS-01), for every counter under a minion that was
 * still plain "x/y" text. Each is the same small dark plate (`.cplate`) the Avenge tally, the Gold plate and the cadence
 * gem sit on, sized in `em` by its seat (`.stepcounter.cseat`).
 *
 *  - `HitMarks`: PUMMEL. A red rim and five slanted red slashes that fill from the bottom as damage is dealt, then the
 *    damage LEFT ("the pummel hit marks is great"). Red is Pummel's alone.
 *  - `QuestPlate`: a QUEST tally. The plate fills with parchment from the left and reads have / need ("just go back
 *    to the parchment option I think, that's simple and makes sense").
 *  - `StepDiamonds`: everything else (the Shop action counters and the other every-N meters). The gold diamonds of the
 *    turn countdown, five at most, then the number LEFT ("I think the diamonds for the general shop ones are ok").
 *    The rim turns gold with a static glow when the next one finishes it.
 *
 * Perf: fills are one layer scaled on one axis (transform only, a short one-shot transition). The glow is a static
 * shadow on its own layer; only its opacity changes. Nothing loops.
 */
import { memo, useEffect, useState } from 'react';
import { GOLD_FLASH_MS } from './GoldPlate';

const clampCount = (rawHave: number, rawNeed: number): { have: number; need: number } => {
  const need = Math.max(1, Math.round(rawNeed));
  return { need, have: Math.min(need, Math.max(0, Math.round(rawHave))) };
};

/** Marks drawn for Pummel, whatever the threshold. */
export const HIT_MARKS = 5;

export interface HitMarksModel { left: number; fills: number[]; label: string }

/** Pure, for tests. Each mark's fill is 0..1; they fill in order. */
export function hitMarksModel(rawHave: number, rawNeed: number): HitMarksModel {
  const { have, need } = clampCount(rawHave, rawNeed);
  const f = have / need;
  const fills = Array.from({ length: HIT_MARKS }, (_, i) => Math.max(0, Math.min(1, f * HIT_MARKS - i)));
  return { left: need - have, fills, label: `${need - have} more damage to deal, ${have} of ${need} dealt` };
}

export interface CounterProps {
  /** Counted so far (0..need). */
  have: number;
  /** What it takes. */
  need: number;
  /** Prefixed to the aria-label. */
  name?: string;
}

export const HitMarks = memo(function HitMarks({ have, need, name }: CounterProps) {
  const m = hitMarksModel(have, need);
  return (
    <span className="cplate hitmarks" role="img" aria-label={name ? `${name}: ${m.label}` : m.label} data-left={m.left}>
      {m.fills.map((s, i) => (
        <span key={i} className="hm-mark" aria-hidden="true"><span className="hm-fill" style={{ transform: `scaleY(${s})` }} /></span>
      ))}
      <span className="hm-num" aria-hidden="true">{m.left}</span>
    </span>
  );
});

export interface QuestPlateProps extends CounterProps {
  /** The done flare: drawn full, with the glow. */
  done?: boolean;
}

export const QuestPlate = memo(function QuestPlate({ have: rawHave, need: rawNeed, name, done }: QuestPlateProps) {
  const { have, need } = clampCount(done ? rawNeed : rawHave, rawNeed);
  const label = `Quest progress ${have} of ${need}`;
  return (
    <span className={`cplate questplate${done ? ' fired' : ''}`} role="img" aria-label={name ? `${name}: ${label}` : label} data-have={have} data-need={need}>
      <span className="qp-clip" aria-hidden="true"><span className="qp-fill" style={{ transform: `scaleX(${have / need})` }} /></span>
      <span className="qp-num" aria-hidden="true">{have}<small>/{need}</small></span>
    </span>
  );
});

/** Diamonds drawn at most. A count of 3 draws three; 7 or 40 draws five that light in proportion. */
export const STEP_DIAMONDS_MAX = 5;

export interface StepDiamondsModel { rest: number; left: number; pips: number; lit: number; near: boolean; label: string }

/** What the diamonds read at rest. Pure, for tests. A full meter means it fired: at rest that is the reset (empty),
 *  the Gold plate's rule, so a fired counter never sits reading 0 to go. */
export function stepDiamondsModel(rawHave: number, rawNeed: number): StepDiamondsModel {
  const { have, need } = clampCount(rawHave, rawNeed);
  const rest = have === need ? 0 : have;
  const pips = Math.min(STEP_DIAMONDS_MAX, need);
  const lit = Math.floor((rest / need) * pips + 1e-6);
  const left = need - rest;
  return { rest, left, pips, lit, near: left === 1 && need > 1, label: `${left} to go, ${rest} of ${need}` };
}

export const StepDiamonds = memo(function StepDiamonds({ have: rawHave, need: rawNeed, name }: CounterProps) {
  const { have, need } = clampCount(rawHave, rawNeed);
  const m = stepDiamondsModel(have, need);
  // It fired: the count reached N on this tick. Decided DURING render (the GoldPlate pattern), so the firing tick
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
  const lit = flash ? m.pips : m.lit;
  return (
    <span
      className={`cplate stepdia${m.near && !flash ? ' ready' : ''}${flash ? ' fired' : ''}`}
      role="img" aria-label={name ? `${name}: ${m.label}` : m.label} data-left={m.left} data-need={need}
    >
      {Array.from({ length: m.pips }, (_, i) => <span key={i} className={`sd-pip${i < lit ? ' on' : ''}`} aria-hidden="true" />)}
      <span className="sd-num" aria-hidden="true">{flash ? 0 : m.left}</span>
    </span>
  );
});
