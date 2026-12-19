/**
 * THE ARC on a combat card (R-FX-SUNMANE-WAVE-01): the carrier mark Sunmane's Rally leaves on a Beast, on the top of its
 * oval frame. No count: the arc alone is the signal (owner + Mike, 2026-12-18); it thickens with what it carries.
 *
 * Static by default: one baked picture (`arcArt.ts`) as a background, no looping animation. Two one-shot cues, transform
 * and opacity: the arc DRAWS ON the first time the light reaches it, and FLARES when its carrier attacks (keyed on its
 * counter, so a remount restarts it and two never stack). Reads its own unit's slot in the arc store, so only this card
 * re-renders when its arc changes.
 */
import { memo } from 'react';
import { arcLevel } from './wavePlan';
import { useSunArc } from './arcStore';

export const SunArc = memo(function SunArc({ uid }: { uid: string }) {
  const v = useSunArc(uid);
  if (!v) return null;
  return (
    <div className="sunarc" aria-hidden="true">
      {/* The flare's bump rides this wrapper (keyed per flare); the mark inside it is the same picture each time. */}
      <div key={`a${v.flare}`} className={`sunarc-art${v.flare > 0 ? ' flare' : ''}`}>
        <div className={`sunarc-mark lv${arcLevel(v.carried)}${v.drawOn ? ' drawon' : ''}`} />
        {v.flare > 0 && <div className="sunarc-hot" />}
      </div>
    </div>
  );
});
