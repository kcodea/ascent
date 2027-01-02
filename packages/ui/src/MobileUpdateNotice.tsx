/**
 * THE UPDATE BAR IN THE PHONE APP (R-MOBILE-UPDATE-01, R-MOBILE-UPDATE-BIG-01). A full-width bar at the foot of the Play
 * screen with one big gold button (owner 2027-01-01: "much larger and easier to see"). It only ever exists on the main
 * screen (PartyHome mounts it), so a restart can never interrupt a match. The states and their words are in
 * mobileUpdate.ts; this draws them and forwards the tap. The whole bar is the button, so a thumb cannot miss it.
 *
 * It is a row of the stage's own layout (mobileUpdateNotice.css), not a floating layer: the card and START move up to
 * make room, and it can never cover START, a drawer or a dialog.
 *
 * It asks the feed when the main screen appears and when the player comes back to the app (at most once every 15
 * minutes). Outside the app it renders nothing and asks nothing.
 */
import { useEffect, useState } from 'react';
import { applyMobileUpdate, checkMobileUpdate, downloadMobileUpdate, mobileUpdate, mobileUpdateLine, onMobileUpdate, type MobileUpdate } from './mobileUpdate';
import { isMobileShell } from './mobileShell';
import './mobileUpdateNotice.css';

export function MobileUpdateNotice() {
  const [s, setS] = useState<MobileUpdate>(mobileUpdate);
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
  if (!line.head) return null;
  const words = <span className="mupd-words"><b>{line.head}</b><small>{line.detail}</small></span>;
  if (!line.tap) {
    return (
      <div className="mupd" role="status">
        {s.state === 'downloading' && <i className="mupd-fill" aria-hidden="true" style={{ transform: `scaleX(${s.percent / 100})` }} />}
        {words}
      </div>
    );
  }
  const go = (): void => { if (line.tap === 'restart') applyMobileUpdate(); else void downloadMobileUpdate(); };
  return (
    <button type="button" className="mupd can-tap" onClick={go}>
      {words}
      <span className="mupd-go">{line.button}</span>
    </button>
  );
}
