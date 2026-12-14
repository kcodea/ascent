import { PhButton, PhDialog } from '../partyHome/kit';
import '../partyHome/shell/shell.css';
import { sfx } from '../sfx';
import { useGame } from '../store';
import { useVersus } from '../versus/versusStore';
import { acceptLegal, LEGAL, needsLegalNotice, openLegalDoc, useLegal, type LegalDocs } from './legal';
import './legal.css';

/** The window itself. It has no close: the only way on is I agree. */
export function TermsNoticeDialog({ docs, onAgree }: { docs: LegalDocs; onAgree: () => void }): JSX.Element {
  return (
    <PhDialog label="Terms and privacy" eyebrow="Before you play" title="Terms and privacy"
      actions={<PhButton variant="primary" onClick={() => { sfx.pulse(); onAgree(); }}>I agree</PhButton>}>
      <div className="lgl-body">
        <p>By playing ASCENT you agree to the Terms of Service and the Privacy Policy.</p>
        <div className="lgl-links">
          <button type="button" className="lgl-link" onClick={() => { sfx.pulse(); openLegalDoc(docs.termsUrl); }}>Read the Terms of Service</button>
          <button type="button" className="lgl-link" onClick={() => { sfx.pulse(); openLegalDoc(docs.privacyUrl); }}>Read the Privacy Policy</button>
        </div>
      </div>
    </PhDialog>
  );
}

/** Where the notice may appear: the main menu, never over a game, a replay or a Versus match. */
export function termsNoticeAllowed(st: { showTitle: boolean; replaying: boolean }, inVersusMatch: boolean): boolean {
  return st.showTitle && !st.replaying && !inVersusMatch;
}

/** Mounted once in Game.tsx. Renders nothing until the documents are published (LEGAL.version) and unanswered. */
export function TermsNotice({ docs = LEGAL }: { docs?: LegalDocs }): JSX.Element | null {
  const accepted = useLegal((s) => s.accepted);
  const onMenu = useGame((s) => termsNoticeAllowed(s, false));
  const inMatch = useVersus((s) => !!s.match && s.match.phase !== 'complete' && s.room?.status === 'in_game');
  if (!needsLegalNotice(docs, accepted) || !onMenu || inMatch) return null;
  return (
    <div className="ph-tokens lgl-host">
      <TermsNoticeDialog docs={docs} onAgree={() => acceptLegal(docs)} />
    </div>
  );
}
