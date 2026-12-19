/**
 * THE BLOCK PLAYER WINDOW and its openers (R-PLAYER-BLOCK-01; rules in blockPlayer.ts).
 *
 * `BlockPlayerHost` is mounted once (Game.tsx) so the window opens over every screen. It also keeps the lobby chat's
 * list of blocked senders in step with the friends list, and reads that list once per signed-in session so a block
 * made last week still hides chat in today's first game.
 */
import { useEffect, useState } from 'react';
import { sfx } from '../sfx';
import { useGame } from '../store';
import { PhButton, PhDialog } from '../partyHome/kit';
import '../partyHome/shell/shell.css';
import '../report/reportPlayer.css';
import { blockPlayer, friendsAccount, refreshFriendsList, unblockPlayer, useFriends } from '../friends/friendsStore';
import { setLobbyChatBlocked } from '../lobbyChat/lobbyChatStore';
import {
  BLOCK_DONE, BLOCK_EXPLAIN, BLOCK_FAILED, BLOCK_GUEST, blockedLookup, canBlockPlayer, closeBlockPlayer, openBlockPlayer,
  useBlockPlayer, type BlockSource, type BlockTarget,
} from './blockPlayer';

type Step = 'ask' | 'busy' | 'failed' | 'blocked' | 'unblocked';

export function BlockPlayerDialog({ target, guest, already, block = blockPlayer, unblock = unblockPlayer, onClose }: {
  target: BlockTarget; guest: boolean; already: boolean; onClose: () => void;
  block?: (userId: string) => Promise<unknown>; unblock?: (userId: string) => Promise<unknown>;
}): JSX.Element {
  // `already` is read once, when the window opens: the list changing under it must not flip the question mid-press.
  const [wasBlocked] = useState(already);
  const [step, setStep] = useState<Step>('ask');
  const close = (): void => { sfx.pulse(); onClose(); };
  const go = (): void => {
    if (step === 'busy') return;
    sfx.pulse();
    setStep('busy');
    void (wasBlocked ? unblock : block)(target.userId).then((r) => { setStep(r ? (wasBlocked ? 'unblocked' : 'blocked') : 'failed'); });
  };
  if (guest) {
    return (
      <PhDialog label="Block player" eyebrow="Block player" title={target.name} onClose={onClose}
        actions={<PhButton variant="primary" size="l" onClick={close}>Close</PhButton>}>
        <p role="status">{BLOCK_GUEST}</p>
      </PhDialog>
    );
  }
  if (step === 'blocked' || step === 'unblocked') {
    return (
      <PhDialog label="Block player" eyebrow="Block player" title={step === 'blocked' ? 'Player blocked' : 'Player unblocked'} onClose={onClose}
        actions={<PhButton variant="primary" size="l" onClick={close}>Close</PhButton>}>
        <p role="status">{step === 'blocked' ? `${target.name} is blocked. ${BLOCK_DONE}` : `${target.name} is no longer blocked.`}</p>
      </PhDialog>
    );
  }
  const busy = step === 'busy';
  return (
    <PhDialog label="Block player" eyebrow={wasBlocked ? 'Unblock player' : 'Block player'} title={target.name} onClose={onClose}
      actions={<>
        <PhButton variant="primary" size="l" disabled={busy} onClick={go}>{busy ? 'Working' : wasBlocked ? 'Unblock' : 'Block'}</PhButton>
        <PhButton size="l" onClick={close}>Cancel</PhButton>
      </>}>
      <p>{wasBlocked ? 'You blocked this player. Unblock them?' : BLOCK_EXPLAIN}</p>
      {step === 'failed' && <p role="alert">{BLOCK_FAILED}</p>}
    </PhDialog>
  );
}

/** Mounted once: the window for whoever `openBlockPlayer` named, and the lobby chat's blocked list kept current. */
export function BlockPlayerHost(): JSX.Element | null {
  const target = useBlockPlayer((s) => s.target);
  const guest = useGame((s) => s.account.anonymous);
  const me = useGame((s) => s.account.userId);
  const blocked = useFriends((s) => s.list?.blocked);
  // One read per signed-in session, so blocks made earlier apply before any friends screen is opened.
  useEffect(() => { if (me && friendsAccount() && !useFriends.getState().list) void refreshFriendsList(); }, [me, guest]);
  useEffect(() => { setLobbyChatBlocked(blockedLookup(blocked)); }, [blocked]);
  useEffect(() => () => closeBlockPlayer(), []);
  if (!target) return null;
  const already = !!blocked?.some((b) => b.userId === target.userId);
  return (
    <div className="ph-tokens rpt-host">
      <BlockPlayerDialog key={target.userId} target={target} guest={guest} already={already} onClose={closeBlockPlayer} />
    </div>
  );
}

/** Is there somebody here I can block? (Another player with an id; never myself.) */
export function useCanBlock(userId: string | null | undefined): userId is string {
  const me = useGame((s) => s.account.userId);
  return canBlockPlayer(userId, me);
}

/** Do I have this player blocked? (From the last friends list.) */
export function useIsBlocked(userId: string | null | undefined): boolean {
  return useFriends((s) => !!userId && !!s.list?.blocked.some((b) => b.userId === userId));
}

/** A kit button on another player's Career page: "Block player", or "Unblock player" once they are blocked. */
export function PhBlockPlayer({ userId, name, source }: { userId: string | null | undefined; name: string; source: BlockSource }): JSX.Element | null {
  const ok = useCanBlock(userId);
  const isBlocked = useIsBlocked(userId);
  if (!ok || !userId) return null;
  return <PhButton size="s" variant="ghost" onClick={() => { sfx.pulse(); openBlockPlayer({ userId, name, source }); }}>{isBlocked ? 'Unblock player' : 'Block player'}</PhButton>;
}

/** A text link under a lobby opponent's pinned card, beside Report player. */
export function BlockPlayerLink({ userId, name, source }: { userId: string | null | undefined; name: string; source: BlockSource }): JSX.Element | null {
  const ok = useCanBlock(userId);
  const isBlocked = useIsBlocked(userId);
  if (!ok || !userId) return null;
  return (
    <button type="button" className="rpt-link" onClick={(e) => { e.stopPropagation(); sfx.pulse(); openBlockPlayer({ userId, name, source }); }}>
      {isBlocked ? 'Unblock player' : 'Block player'}
    </button>
  );
}
