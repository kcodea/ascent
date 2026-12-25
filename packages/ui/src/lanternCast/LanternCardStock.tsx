/** The unseen Lantern of Souls a cast from your hand copies as it folds (R-FX-LANTERN-SOULS-01). */
import { memo, useMemo, useRef } from 'react';
import { Card } from '../Card';
import { conjuredView } from '../Recruit';
import { useGame } from '../store';
import { LANTERN_HOST } from './lanternFx';
import { LANTERN_ID } from './lanternSource';

/** Mounted once, with the run (`Game.tsx`). It is made when you first hold one, and again only when its printed numbers change. */
export const LanternCardStock = memo(function LanternCardStock() {
  const seen = useRef(false);
  const text = useGame((s) => {
    seen.current ||= s.run.hand.some((c) => c.cardId === LANTERN_ID);
    return seen.current ? conjuredView(LANTERN_ID, s.run)?.text ?? '' : null;
  });
  const view = useMemo(() => (text === null ? null : conjuredView(LANTERN_ID, useGame.getState().run)), [text]);
  return view ? <div className={LANTERN_HOST} aria-hidden="true"><div className="studycast-face"><Card card={view} forceFull plated /></div></div> : null;
});
