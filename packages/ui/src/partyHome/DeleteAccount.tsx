/**
 * DELETE MY ACCOUNT in Settings > Account (R-ACCOUNT-DELETE-01, owner 2026-12-13; rules in accountDeletion.ts).
 *
 * One row. With nothing pending: "Delete account" opens a window that says what is erased and makes the player type
 * their name (the word DELETE when they have none) before the button works. With a deletion pending: the date it
 * happens, and "Keep my account" to cancel. The player stays signed in during the 14 days, so a guest (who has no way
 * to sign back in) can still cancel.
 *
 * The row is left out when the server side is not there yet, or cannot be reached: the game never shows a delete
 * button it cannot honour.
 */
import { isPhone } from '../deviceClass';
import { useEffect, useId, useState } from 'react';
import { sfx } from '../sfx';
import { useGame } from '../store';
import { supabaseClient } from '../remoteBoards';
import {
  ACCOUNT_DELETION_GRACE_DAYS, confirmMatches, confirmPhrase, daysLeft, purgeDateText, supabaseAccountDeletionApi,
  type AccountDeletionApi, type AccountDeletionState,
} from '../accountDeletion';
import { PhButton, PhDialog, PhField } from './kit';
import { Row } from './pages/phSettingsParts';

const liveApi = supabaseAccountDeletionApi(supabaseClient);

/** Pure: the pending row's note. */
export function pendingNote(purgeAfter: string, now: number = Date.now()): string {
  const d = daysLeft(purgeAfter, now);
  const when = d <= 0 ? 'within a day' : d === 1 ? 'in 1 day' : `in ${d} days`;
  return `Your account will be erased on ${purgeDateText(purgeAfter)} (${when}). You can still keep it.`;
}

export function DeleteAccountDialog({ playerName, busy, failed, onConfirm, onClose }: {
  playerName: string; busy: boolean; failed: boolean; onConfirm: () => void; onClose: () => void;
}): JSX.Element {
  const [typed, setTyped] = useState('');
  const phrase = confirmPhrase(playerName);
  const ok = confirmMatches(typed, playerName);
  const go = (): void => { if (!ok || busy) return; sfx.pulse(); onConfirm(); };
  return (
    <PhDialog label="Delete account" eyebrow="This cannot be undone" title="Delete your account?" onClose={onClose}
      actions={<>
        <PhButton variant="primary" size="l" disabled={!ok || busy} onClick={go}>{busy ? 'Working' : 'Delete my account'}</PhButton>
        <PhButton size="l" onClick={() => { sfx.pulse(); onClose(); }}>Cancel</PhButton>
      </>}>
      <div className="phk-dlgtext">
        <p>In {ACCOUNT_DELETION_GRACE_DAYS} days your account is erased for good: your name, rank, progress, Aether, skins, packs, friends, messages, guides, replays and saved game.</p>
        <p>Boards you have already played stay in the game for other players to fight, with your name removed.</p>
        <p>Until then you can change your mind here in Settings.</p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); go(); }}>
        <PhField label={`Type ${phrase} to confirm`} value={typed} autoFocus={!isPhone()} maxLength={40}
          onChange={(e) => setTyped(e.target.value)}
          error={failed ? 'That did not go through. Check your connection and try again.' : undefined} />
      </form>
    </PhDialog>
  );
}

/** The Settings row. `api` is injectable for tests. */
export function DeleteAccountRow({ api = liveApi }: { api?: AccountDeletionApi }): JSX.Element | null {
  const userId = useGame((s) => s.account.userId);
  const playerName = useGame((s) => s.playerName);
  const [state, setState] = useState<AccountDeletionState>({ status: 'unavailable' });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const id = useId();

  useEffect(() => {
    let live = true;
    if (!userId) { setState({ status: 'unavailable' }); return; }
    void api.status().then((s) => { if (live) setState(s); });
    return () => { live = false; };
  }, [api, userId]);

  if (!userId || state.status === 'absent' || state.status === 'unavailable') return null;

  const request = (): void => {
    setBusy(true); setFailed(false);
    void api.request().then((s) => {
      setBusy(false);
      if (s.status === 'pending') { setState(s); setOpen(false); } else setFailed(true);
    });
  };
  const keep = (): void => {
    sfx.pulse();
    setBusy(true);
    void api.cancel().then((s) => { setBusy(false); if (s.status === 'none') setState(s); });
  };

  if (state.status === 'pending') {
    return (
      <Row label="Account deletion pending" note={pendingNote(state.purgeAfter)} labelId={`${id}l`} noteId={`${id}n`}>
        <PhButton variant="primary" size="s" disabled={busy} onClick={keep}>Keep my account</PhButton>
      </Row>
    );
  }
  return (
    <>
      <Row label="Delete account" note={`Erases your account and everything on it after ${ACCOUNT_DELETION_GRACE_DAYS} days.`} labelId={`${id}l`} noteId={`${id}n`}>
        <PhButton size="s" onClick={() => { sfx.pulse(); setFailed(false); setOpen(true); }}>Delete</PhButton>
      </Row>
      {open && <DeleteAccountDialog playerName={playerName} busy={busy} failed={failed} onConfirm={request} onClose={() => setOpen(false)} />}
    </>
  );
}
