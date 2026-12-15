/**
 * THE REPORT PLAYER WINDOW and its openers (R-PLAYER-REPORT-01; rules in reportPlayer.ts).
 *
 * `ReportPlayerHost` is mounted once (Game.tsx) so the window opens over every screen, in a game or out of one. It
 * carries the party home's tokens itself (`ph-tokens`), since a lobby has no party-home shell around it.
 */
import { useEffect, useState } from 'react';
import { sfx } from '../sfx';
import { useGame } from '../store';
import { PhButton, PhDialog, PhField, PhSegmented } from '../partyHome/kit';
import '../partyHome/shell/shell.css';
import './reportPlayer.css';
import {
  REPORT_NOTE_MAX, REPORT_OUTCOME_TEXT, REPORT_REASONS, canReportPlayer, closeReportPlayer, openReportPlayer, sendPlayerReport,
  useReportPlayer, type ReportOutcome, type ReportReason, type ReportSource, type ReportTarget,
} from './reportPlayer';
import { openBlockPlayer } from '../block/blockPlayer';

export function ReportPlayerDialog({ target, guest, send = sendPlayerReport, onClose }: {
  target: ReportTarget; guest: boolean; onClose: () => void;
  send?: (t: ReportTarget, reason: ReportReason, note: string) => Promise<ReportOutcome>;
}): JSX.Element {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ReportOutcome | null>(guest ? 'guest' : null);
  const close = (): void => { sfx.pulse(); onClose(); };
  const go = (): void => {
    if (!reason || busy) return;
    sfx.pulse();
    setBusy(true);
    void send(target, reason, note).then((o) => { setBusy(false); setOutcome(o); });
  };
  // Sent, already reported, a guest, or the day's limit: nothing more to fill in. A failed send keeps the form.
  const done = outcome === 'sent' || outcome === 'already' || outcome === 'guest' || outcome === 'too_many';
  if (done) {
    return (
      <PhDialog label="Report player" eyebrow="Report player" title={outcome === 'sent' ? 'Report sent' : target.name} onClose={onClose}
        actions={<>
          <PhButton variant="primary" size="l" onClick={close}>Close</PhButton>
          {/* R-PLAYER-BLOCK-01: a report is the moment a player most wants the block too. */}
          {(outcome === 'sent' || outcome === 'already') && (
            <PhButton size="l" onClick={() => { sfx.pulse(); onClose(); openBlockPlayer({ userId: target.userId, name: target.name, source: 'report' }); }}>Block player</PhButton>
          )}
        </>}>
        <p role="status">{outcome === 'sent' ? `Thank you. We review every report. ${target.name} is not told who reported them.` : REPORT_OUTCOME_TEXT[outcome]}</p>
      </PhDialog>
    );
  }
  return (
    <PhDialog label="Report player" eyebrow="Report player" title={target.name} onClose={onClose}
      actions={<>
        <PhButton variant="primary" size="l" disabled={!reason || busy} onClick={go}>{busy ? 'Sending' : 'Send report'}</PhButton>
        <PhButton size="l" onClick={close}>Cancel</PhButton>
      </>}>
      <form className="rpt-form" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <PhSegmented label="What is wrong?" value={reason} options={REPORT_REASONS} disabled={busy}
          onPick={(v) => { sfx.pulse(); setReason(v); }} />
        <PhField label="Anything we should know (optional)" value={note} maxLength={REPORT_NOTE_MAX} showCount disabled={busy}
          onChange={(e) => setNote(e.target.value)}
          error={outcome ? REPORT_OUTCOME_TEXT[outcome] : undefined} />
      </form>
    </PhDialog>
  );
}

/** Mounted once: the window for whoever `openReportPlayer` named. */
export function ReportPlayerHost(): JSX.Element | null {
  const target = useReportPlayer((s) => s.target);
  const guest = useGame((s) => s.account.anonymous);
  // A screen change never leaves the window open over the wrong player.
  useEffect(() => () => closeReportPlayer(), []);
  if (!target) return null;
  return (
    <div className="ph-tokens rpt-host">
      <ReportPlayerDialog key={target.userId} target={target} guest={guest} onClose={closeReportPlayer} />
    </div>
  );
}

/** Is there somebody here I can report? (Another player with an id; never myself.) */
export function useCanReport(userId: string | null | undefined): userId is string {
  const me = useGame((s) => s.account.userId);
  return canReportPlayer(userId, me);
}

/** A kit button: "Report player" on another player's Career page. Nothing on your own page or for a player with no id. */
export function PhReportPlayer({ userId, name, source }: { userId: string | null | undefined; name: string; source: ReportSource }): JSX.Element | null {
  const ok = useCanReport(userId);
  if (!ok || !userId) return null;
  return <PhButton size="s" variant="ghost" onClick={() => { sfx.pulse(); openReportPlayer({ userId, name, source }); }}>Report player</PhButton>;
}

/** A text link: "Report player" under a lobby opponent's pinned card. */
export function ReportPlayerLink({ userId, name, source }: { userId: string | null | undefined; name: string; source: ReportSource }): JSX.Element | null {
  const ok = useCanReport(userId);
  if (!ok || !userId) return null;
  return (
    <button type="button" className="rpt-link" onClick={(e) => { e.stopPropagation(); sfx.pulse(); openReportPlayer({ userId, name, source }); }}>
      Report player
    </button>
  );
}
