/**
 * THE SUSPENDED NOTICE (R-MOD-SANCTION-01; wording and rules in sanctions.ts).
 *
 * Mounted once (Game.tsx). When this device was signed out because its account is suspended, the player is told
 * once, on the main menu, never over a game: that it happened, until when, and where to ask. It carries the party
 * home's tokens itself (`ph-tokens`), like the report window.
 */
import { sfx } from '../sfx';
import { useGame } from '../store';
import { PhButton, PhDialog } from '../partyHome/kit';
import '../partyHome/shell/shell.css';
import { dismissSuspendedNotice, suspendedText, useSanctions } from './sanctions';

export function SuspendedNotice(): JSX.Element | null {
  const suspended = useSanctions((s) => s.suspended);
  const onMenu = useGame((s) => s.showTitle && !s.replaying);
  if (!suspended || !onMenu) return null;
  const close = (): void => { sfx.pulse(); dismissSuspendedNotice(); };
  return (
    <div className="ph-tokens">
      <PhDialog label="Account suspended" eyebrow="Account" title="Account suspended" onClose={dismissSuspendedNotice}
        actions={<PhButton variant="primary" size="l" onClick={close}>Close</PhButton>}>
        <p role="status">{suspendedText(suspended)}</p>
      </PhDialog>
    </div>
  );
}
