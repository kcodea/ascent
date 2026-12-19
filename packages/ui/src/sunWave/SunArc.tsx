/**
 * THE ARC on a combat card (R-FX-SUNMANE-WAVE-01): the carrier mark Sunmane's Rally leaves on a Beast, on the top of its
 * oval frame, with a small plate counting how many times it has been given the Rally this fight ("x2").
 *
 * Static by default: one baked picture (`arcArt.ts`) as a background, no looping animation. Three one-shot cues, all
 * transform and opacity: the arc DRAWS ON the first time the light reaches it, a small "x2" TAG pops on each landing,
 * and the arc FLARES when its carrier attacks. Each cue is keyed on its counter, so a remount restarts it and two never
 * stack. Reads its own unit's slot in the arc store, so only this card re-renders when its arc changes.
 */
import { memo } from 'react';
import { arcLevel } from './wavePlan';
import { useSunArc } from './arcStore';

export const SunArc = memo(function SunArc({ uid }: { uid: string }) {
  const v = useSunArc(uid);
  if (!v || v.stack <= 0) return null;
  return (
    <div className="sunarc" aria-hidden="true">
      {/* The flare's bump rides this wrapper (keyed per flare); the mark inside it is the same picture each time. */}
      <div key={`a${v.flare}`} className={`sunarc-art${v.flare > 0 ? ' flare' : ''}`}>
        <div className={`sunarc-mark lv${arcLevel(v.carried)}${v.drawOn ? ' drawon' : ''}`} />
        {v.flare > 0 && <div className="sunarc-hot" />}
      </div>
      <span key={`p${v.hit}`} className={`cplate sunarc-plate${v.hit > 0 ? ' pop' : ''}`}>x{v.stack}</span>
      {v.hit > 0 && <span key={`t${v.hit}`} className="sunarc-tag">x{v.stack}</span>}
    </div>
  );
});
