/**
 * THE EVENT POP-UP on the watch screen (R-SPECTATE-POPUPS-01; rules in `livePopups.ts`): a small card (the tag, e.g.
 * FINAL 2, the player's name, round and phase, Watch) over the game's top-right corner, clear of the board, the hand, the shop and the hero.
 * One at a time; it leaves by itself. In the stage (stageHost), so it sits in the game's own corner at any scale.
 * Motion: one-shot transform + opacity. Listens to the shared listing's moments (no stream of its own).
 */
import { memo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ancientArt, heroThumb, runeArt } from '../art';
import { ANCIENTS, type AncientId } from '@game/sim';
import { RUNE_INDEX } from '@game/content';
import { useFriends } from '../friends/friendsStore';
import { Icon } from '../Icon';
import { LbHeroFrame } from '../LadderBits';
import { sfx } from '../sfx';
import { heroPortrait, opponentSkins } from '../skins/skins';
import { frameIdOf } from '../portraitFrame/PortraitFrame';
import { useShowOpponentCosmetics } from '../cosmetics/opponentCosmetics';
import { useSpectate } from '../versus/spectate';
import { useGame } from '../store';
import { stageHost } from '../stage';
import { decideMoment, dismiss, offer, tick, useLivePopups, EMPTY_QUEUE, type Popup } from './livePopups';
import { onLiveRoomEvent, useLiveRoom, useLiveRoomLease } from './liveRoomStore';
import { EVENT_ICON, EVENT_LABEL, momentDetail } from './liveRoomText';
import { liveNameOf } from './liveTargets';
import { useLiveWatch } from './liveWatch';
import { switchLiveGame, useLiveSwitch } from './liveSwitch';
import { useSpectatorPrefs } from './spectatorPrefs';
import { useTheaterOn } from './LiveTheater';
import './liveRoom.css';
import './livePopup.css';

/** A live lobby game is being watched (any device; the rail is desktop only, the pop-ups are not). */
function useWatchingLive(): boolean {
  const game = useLiveWatch((s) => !!s.game);
  const active = useSpectate((s) => s.active);
  const versusScreen = useGame((s) => s.run.mode === 'versus');
  return game && active && !versusScreen;
}

export function LivePopupHost(): JSX.Element | null {
  const on = useWatchingLive();
  useLiveRoomLease(on);
  useEffect(() => {
    if (!on) { useLivePopups.setState(EMPTY_QUEUE, true); return undefined; }
    const off = onLiveRoomEvent((e) => {
      if (useLiveSwitch.getState().to) return;
      const rows = useLiveRoom.getState().rows ?? [];
      const friendGames = new Set((useFriends.getState().list?.friends ?? []).map((f) => f.watchId).filter((x): x is string => !!x));
      const what = decideMoment(e, useSpectatorPrefs.getState(), useLiveWatch.getState().game, rows, friendGames);
      const row = rows.find((r) => r.game_id === e.gameId);
      if (!row || what === 'none') return;
      if (what === 'jump') { void switchLiveGame(row); return; }
      useLivePopups.setState(offer(useLivePopups.getState(), { e, row, shownAt: 0 }, Date.now()), true);
    });
    // One check a second while something is up or waiting: the pop-up's own clock, never per frame.
    const id = window.setInterval(() => {
      const q = useLivePopups.getState();
      if (!q.current && !q.pending) return;
      const next = tick(q, Date.now());
      if (next !== q) useLivePopups.setState(next, true);
    }, 1000);
    return () => { off(); window.clearInterval(id); };
  }, [on]);
  const current = useLivePopups((s) => s.current);
  if (!on || !current || typeof document === 'undefined') return null;
  return createPortal(<PopupCard key={`${current.e.gameId}${current.e.at}`} p={current} />, stageHost());
}

const PopupCard = memo(function PopupCard({ p }: { p: Popup }) {
  const showOpp = useShowOpponentCosmetics();
  const railOpen = useSpectatorPrefs((s) => s.railOpen);
  const theater = useTheaterOn();
  const skins = opponentSkins(showOpp, p.row.cosmetics);
  const name = liveNameOf(p.row);
  // A rune or Ancient pick shows its own art in place of the portrait (a cheap lookup; absent art keeps the portrait).
  const art = p.e.kind === 'rune' && p.e.rune ? runeArt(p.e.rune) : p.e.kind === 'ancient' && p.e.ancient ? ancientArt(p.e.ancient) : undefined;
  const close = (): void => useLivePopups.setState(dismiss(useLivePopups.getState()), true);
  return (
    <div className={`lvt-pop t-${p.e.kind}${theater && railOpen ? ' beside' : ''}`} role="status" aria-live="polite">
      {art ? <img className="lvt-popart" src={art} alt="" draggable={false} decoding="sync" />
        : <span className="lvt-port sm"><LbHeroFrame heroId={p.row.hero_id} art={heroThumb(heroPortrait(p.row.hero_id, skins))} frameId={frameIdOf(skins)} /></span>}
      <span className="lvt-poptext">
        <span className={`lvr-tag t-${p.e.kind}`}><Icon name={EVENT_ICON[p.e.kind]} />{EVENT_LABEL[p.e.kind]}</span>
        <b>{name}</b>
        <small>{momentDetail(p.e, p.row, NAMES)}</small>
      </span>
      <button type="button" className="lvt-popgo" onClick={() => { sfx.pulse(); close(); void switchLiveGame(p.row); }}>Watch</button>
      <button type="button" className="lvt-popx" aria-label="Dismiss" onClick={() => { sfx.tick(); close(); }}>×</button>
    </div>
  );
});

const NAMES = {
  rune: (id: string): string | null => RUNE_INDEX[id]?.name ?? null,
  ancient: (id: string): string | null => ANCIENTS[id as AncientId]?.name ?? null,
};
