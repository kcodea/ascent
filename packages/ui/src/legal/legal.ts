/**
 * TERMS AND PRIVACY (R-LEGAL-NOTICE-01, owner 2026-12-14: "Yes, build it").
 *
 * Both app stores want the terms and the privacy policy linked from inside the game, and Apple expects a player to
 * agree to terms before using chat. One notice on the main menu, once per device per version of the documents, and
 * two links under Settings > Account.
 *
 * SWITCHED ON 2026-12-14 (owner: "deploy the site to production", then "Yes, open it"): both pages are live at the
 * addresses below. `version` is the date of the documents players agreed to (apps/site/legal/*.md); change it only
 * when the documents change in a way players should see again, because a new date asks EVERYONE again. Set to null,
 * nothing shows: no notice, no Settings links.
 */
import { create } from 'zustand';

export interface LegalDocs { version: string | null; termsUrl: string; privacyUrl: string }

export const LEGAL: LegalDocs = {
  version: '2026-12-14',
  termsUrl: 'https://projectascent.app/terms',
  privacyUrl: 'https://projectascent.app/privacy',
};

export const LEGAL_ACCEPTED_KEY = 'ascent.legal.accepted';

function readAccepted(): string | null {
  try { return window.localStorage.getItem(LEGAL_ACCEPTED_KEY); } catch { return null; }
}

interface LegalStore { accepted: string | null }
/** Which version of the documents this device agreed to. Read once; `acceptLegal` keeps it in step. */
export const useLegal = create<LegalStore>(() => ({ accepted: typeof window === 'undefined' ? null : readAccepted() }));

/** For tests, and after another tab agreed: read the device's answer again. */
export function reloadLegal(): void { useLegal.setState({ accepted: readAccepted() }); }

/** True when the documents are published and this device has not agreed to THIS version. */
export function needsLegalNotice(docs: LegalDocs, accepted: string | null): boolean {
  return docs.version !== null && accepted !== docs.version;
}

/** The player pressed I agree. Kept on the device; storage being unavailable still lets them play this session. */
export function acceptLegal(docs: LegalDocs = LEGAL): void {
  if (docs.version === null) return;
  try { window.localStorage.setItem(LEGAL_ACCEPTED_KEY, docs.version); } catch { /* private mode: asked again next launch */ }
  useLegal.setState({ accepted: docs.version });
}

/** Open a document in the player's browser (the desktop shell hands an https link to the system browser). */
export function openLegalDoc(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}
