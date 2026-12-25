/** The unseen Quick Study card a cast copies (R-FX-QUICK-STUDY-01). Apart from `studyCard.ts`, which Edge Fire loads: this one needs the Shop's code. */
import { memo, useMemo } from 'react';
import { Card } from '../Card';
import { conjuredView } from '../Recruit';
import { useGame } from '../store';
import { STUDY_HOST } from './studyCard';
import { QUICK_STUDY } from './studySource';

/** Mounted once, with the run (`Game.tsx`). Its text never changes, so it is made once. */
export const StudyCardStock = memo(function StudyCardStock() {
  const view = useMemo(() => conjuredView(QUICK_STUDY, useGame.getState().run), []);
  return view ? <div className={STUDY_HOST} aria-hidden="true"><div className="studycast-face"><Card card={view} forceFull plated /></div></div> : null;
});
