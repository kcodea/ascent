/**
 * THE PATCH NOTES PAGE (owner 2026-10-29, R-PATCHNOTES-PAGE-01: "patch notes should also be a page"). A menu page
 * exactly like Settings. It opens from the top nav, on the menus and inside the in-game menu alike (one
 * component, both places). It was a centred overlay with its own close; Back, Escape or Resume
 * now close it, the same as every other page.
 *
 * The changelog itself (`PhPatchNotes`, ~400 KB of text) is its own chunk, fetched on first open; the shell paints at
 * once, so a hop from another page never shows the screen underneath while it loads.
 */
import { lazy, Suspense } from 'react';
import { useGame } from './store';
import { MenuSidebar, SidebarHost } from './MenuSidebar';

const PhPatchNotes = lazy(() => import('./partyHome/pages/PhPatchNotes').then((m) => ({ default: m.PhPatchNotes })));

export function PatchNotesPage() {
  const show = useGame((s) => s.showPatchNotes);
  if (!show) return null;
  return (
    <SidebarHost className="lbpage pn-page ph-shellpage">
      <MenuSidebar current="patchnotes" />
      <Suspense fallback={null}><PhPatchNotes /></Suspense>
    </SidebarHost>
  );
}
