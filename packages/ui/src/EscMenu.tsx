import { lazy, Suspense } from 'react';
import { useGame } from './store';
import { MenuSidebar, SidebarHost } from './MenuSidebar';

const PhSettings = lazy(() => import('./partyHome/pages/PhSettings').then((m) => ({ default: m.PhSettings })));

/** THE SETTINGS PAGE (owner 2026-10-29, R-ESC-SIDEBAR-01): a menu page like the others, on the main menu and inside the
 *  in-game menu alike; `PhSettings` draws every setting. Leaving a game (Save & Quit, Concede, Leave replay, ...) is not
 *  here: it sits on the in-game rail (`gameMenuParts.tsx`). Mounted only while open (the store's `settingsOpen`). */
export function SettingsPage() {
  const show = useGame((s) => s.settingsOpen);
  if (!show) return null;
  return (
    <SidebarHost className="lbpage set-page ph-shellpage">
      <MenuSidebar current="settings" />
      <Suspense fallback={null}><PhSettings /></Suspense>
    </SidebarHost>
  );
}
