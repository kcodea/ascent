/**
 * THE UPDATE NOTICE IN THE PHONE APP (R-MOBILE-UPDATE-01): the phone twin of UpdateReadyNotice. Same plate, same spot
 * under START, and like it only ever on the main screen (PartyHome mounts it), so a restart can never interrupt a
 * match. The states and their lines are in mobileUpdate.ts; this renders one line and forwards the tap.
 *
 * It asks the feed when the main screen appears and when the player comes back to the app (at most once every 15
 * minutes). Outside the app it renders nothing and asks nothing.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { applyMobileUpdate, checkMobileUpdate, downloadMobileUpdate, mobileUpdate, mobileUpdateLine, onMobileUpdate, type MobileUpdate } from './mobileUpdate';
import { isMobileShell } from './mobileShell';
import { UPDATE_NOTICE_ANCHOR, updateNoticePlace } from './UpdateReadyNotice';
import { onStageChange, rectToStage, stageHost, stageViewport } from './stage';
import './updatedPanel.css';

export function MobileUpdateNotice() {
  const [s, setS] = useState<MobileUpdate>(mobileUpdate);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!isMobileShell()) return undefined;
    setS(mobileUpdate());
    const off = onMobileUpdate(setS);
    void checkMobileUpdate();
    const onShow = (): void => { if (document.visibilityState === 'visible') void checkMobileUpdate(); };
    document.addEventListener('visibilitychange', onShow);
    return () => { off(); document.removeEventListener('visibilitychange', onShow); };
  }, []);
  const line = mobileUpdateLine(s);
  useLayoutEffect(() => {
    if (!line.text) return undefined;
    const measure = (): void => {
      const el = ref.current;
      const a = document.querySelector(UPDATE_NOTICE_ANCHOR);
      if (!el || !a) { setPlace(null); return; }
      setPlace(updateNoticePlace(rectToStage(a.getBoundingClientRect()), { height: rectToStage(el.getBoundingClientRect()).height }, stageViewport().h));
    };
    measure();
    return onStageChange(measure);
  }, [line.text]);
  if (!line.text) return null;
  const style: CSSProperties | undefined = place ? { left: place.left, top: place.top } : undefined;
  const under = place ? ' under-start' : '';
  if (!line.tap) return createPortal(<div ref={ref} className={`updnotice${under}`} style={style} role="status">{line.text}</div>, stageHost());
  const go = (): void => { if (line.tap === 'restart') applyMobileUpdate(); else void downloadMobileUpdate(); };
  return createPortal(
    <div ref={ref} className={`updnotice can-click${under}`} style={style} role="button" tabIndex={0}
      onClick={go} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') go(); }}>
      {line.text}
    </div>,
    stageHost(),
  );
}
