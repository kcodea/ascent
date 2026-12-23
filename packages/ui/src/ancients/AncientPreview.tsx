import { useMemo, type WheelEvent as ReactWheelEvent } from 'react';
import { ANCIENT_IDS, ANCIENTS, type AncientId } from '@game/sim';
import { AncientCard } from './AncientCard';
import { ancientColor } from './ancientsConfig';
import { PagedPreview, usePageCycler, type PreviewAnchor } from './PagedPreview';

/**
 * THE ANCIENTS PREVIEW CARD (owner ruling 6 + the polish brief): hovering the meter opens a card beside the hero
 * power showing the meter's count and rule, then ONE Ancient at a time (an `AncientCard`: full art, name, and its text for the CURRENT hero) with
 * page dots. The mouse wheel cycles all of them (a smooth slide + cross-fade), the arrow buttons do the same for a
 * pointer without a wheel, and ←/→ do it while the card (or the meter) has focus.
 *
 * The shell (placement, motion, wheel, dots) is `PagedPreview`, shared with Rossler's power faces (2026-12-03), so the
 * two browse cards cannot drift. Motion: WAAPI on transform + opacity only, one-shot per step. Layout is read ONCE per
 * open (the anchor rect), never per frame. Reduced motion: a plain fade.
 */
export type { PreviewAnchor } from './PagedPreview';

export function useAncientCycler(start: AncientId): {
  index: number; dir: 1 | -1; step: (d: 1 | -1) => void; go: (i: number) => void; onWheel: (e: ReactWheelEvent) => void;
} {
  return usePageCycler(ANCIENT_IDS.length, Math.max(0, ANCIENT_IDS.indexOf(start)));
}

export function AncientPreview({ heroId, anchor, leaving = false, inMs = 180, outMs = 110, index, dir, step, go, onWheel, pickedId, meter, onPointerEnter, onPointerLeave }: {
  heroId: string;
  anchor: PreviewAnchor;
  /** Sliding + fading out (the pointer left); the parent unmounts it after `outMs`. */
  leaving?: boolean;
  inMs?: number;
  outMs?: number;
  index: number;
  dir: 1 | -1;
  step: (d: 1 | -1) => void;
  go: (i: number) => void;
  onWheel: (e: ReactWheelEvent) => void;
  /** The Ancient locked in for this run, marked on its page. */
  pickedId?: AncientId;
  /** The meter's exact count and what fills it, above the pages. Absent once an Ancient is picked. */
  meter?: { points: number; cost: number; rule: string };
  onPointerEnter: () => void;
  onPointerLeave: () => void;
}): JSX.Element {
  const pages = useMemo(() => (pickedId ? [pickedId] : ANCIENT_IDS).map((a) => ({
    key: a, label: ANCIENTS[a].name, color: ancientColor(a),
    node: <AncientCard id={a} heroId={heroId} tag={a === pickedId ? 'yours' : undefined} />,
  })), [heroId, pickedId]);
  return (
    <PagedPreview pages={pages} kicker={pickedId ? 'Your Ancient' : 'The Ancients'} hint="scroll to browse"
      header={meter && <div className="anc-pv-meter"><b>{meter.points}/{meter.cost}</b><span>{meter.rule}</span></div>} ariaLabel="The Ancients" dotsLabel="Choose an Ancient"
      prevLabel="Previous Ancient" nextLabel="Next Ancient" anchor={anchor} leaving={leaving} inMs={inMs} outMs={outMs}
      index={index} dir={dir} step={step} go={go} onWheel={onWheel} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave} measureKey={heroId} />
  );
}
