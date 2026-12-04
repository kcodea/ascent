import { forwardRef, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { PackCard, PackOpenResult } from '@game/progression';
import { stageHost } from '../../stage';
import { PackFace } from '../packOpening/packFaces';
import type { PackEquip } from '../packOpening/packEquip';
import { rewardPreview } from '../rewardPreview';
import { packArtFor } from '../packOpening/packArt';
import { packGlowRarity } from '../packOpening/packGlow';

/**
 * THE SESSION DECK (R-PROG-PACK-29, owner 2026-12-03: "can we have the cards slide over into a deck on the side? with a
 * thumbnail that says 'click to view all rewards from this session' and then clicking on it opens a simple grid view of
 * 5 columns. if they open enough packs, we should signal that they can scroll to view more. in the center we can have a
 * return to shop button"). Every pack opened since the Pack Shop opened, newest first, one row a pack with its wrapper art. The deck is always mounted (hidden
 * while empty) so the end screen's cards always have a place to fly to.
 */
export interface SessionDeckProps {
  /** The packs opened this session, newest first. */
  session: readonly PackOpenResult[];
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  equip?: PackEquip;
  reduced: boolean;
  /**
   * A card has just landed on the deck (`n` counts the landings, `big`: the pack's last): a burst of light and a bump
   * (owner 2026-12-04: "can we also have some pulsing burst of energy when the cards land in the session deck?").
   */
  pulse?: { n: number; big: boolean } | null;
}

const cardsOf = (session: readonly PackOpenResult[]): number => session.reduce((n, r) => n + r.cards.length, 0);

export const SessionDeck = forwardRef<HTMLButtonElement, SessionDeckProps>(function SessionDeck({ session, open, onOpen, onClose, equip, reduced, pulse }, ref) {
  const count = cardsOf(session);
  // the deck's top faces: the latest three cards, the newest on top
  const top = session.flatMap((r) => [...r.cards].reverse()).slice(0, 3).reverse();
  return (
    <>
      <button ref={ref} type="button" className={`pks-deck${count > 0 ? '' : ' pks-deck-empty'}`} onClick={onOpen}
              {...(count > 0 ? null : { tabIndex: -1, 'aria-hidden': true })}
              aria-label={`View all ${count} rewards from this session`} data-testid="pks-deck">
        <span className={`pks-deck-stack${pulse && !reduced ? ` pks-deck-bump-${pulse.n % 2 ? 'a' : 'b'}` : ''}`} aria-hidden>
          {pulse && !reduced && <span key={`g${pulse.n}`} className={`pks-deck-glow${pulse.big ? ' pks-deck-big' : ''}`} />}
          {top.map((c, i) => (
            <span key={`${session.length}-${i}`} className="pks-deck-card" style={{ '--pks-deck-i': i - (top.length - 1) } as CSSProperties}>
              <PackFace card={c} phase="tray" still />
            </span>
          ))}
          {pulse && !reduced && <span key={`r${pulse.n}`} className={`pks-deck-ring${pulse.big ? ' pks-deck-big' : ''}`} />}
          {count > 0 && <span className="pks-deck-count">{count}</span>}
        </span>
        <span className="pks-deck-words" aria-hidden>Click to view all rewards from this session</span>
      </button>
      {open && <SessionGrid session={session} onClose={onClose} equip={equip} reduced={reduced} />}
    </>
  );
});

function SessionGrid({ session, onClose, equip, reduced }: { session: readonly PackOpenResult[]; onClose: () => void; equip?: PackEquip; reduced: boolean }) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const backRef = useRef<HTMLButtonElement | null>(null);
  /** Whether the list is scrolled off its top (that edge fades) and has more below its fold (that edge fades, and the cue). */
  const [edge, setEdge] = useState({ top: false, more: false });
  /** Read on mount and on scroll, never per frame; the same answer sets nothing (no re-render while scrolling). */
  const look = useCallback((): void => {
    const el = listRef.current;
    if (!el) return;
    const top = el.scrollTop > 4, more = el.scrollHeight - el.clientHeight - el.scrollTop > 4;
    setEdge((e) => (e.top === top && e.more === more ? e : { top, more }));
  }, []);
  useEffect(() => { look(); backRef.current?.focus(); }, [look]);
  // Esc closes the grid, not the shop (window, capture: heard before the shop's own Esc)
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) closeRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  // a card put on: every tile reads its button again (one slot's other pulls are no longer the worn one)
  const [, setWorn] = useState(0);
  const total = session.reduce((n, r) => n + r.cards.length, 0);
  return createPortal(
    <div className={`pks-session${reduced ? ' pks-session-still' : ''}`} role="dialog" aria-modal="true" aria-label="Rewards from this session"
         onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} data-testid="pks-session">
      <div className="pks-session-panel">
        <div className="pks-session-head">{`Rewards this session · ${total}`}</div>
        <div className={`pks-session-list${edge.top ? ' pks-session-top' : ''}${edge.more ? ' pks-session-more' : ''}`} ref={listRef} onScroll={look}>
          {/* one row a pack, newest first: the pack's wrapper on the left, then what was in it (owner 2026-12-04) */}
          <ol className="pks-session-rows">
            {session.map((r, p) => {
              const art = packArtFor(r.pack);
              return (
                <li key={session.length - p} className={`pks-session-row r-${packGlowRarity(r.pack)}`} aria-label={r.pack.name}>
                  <div className="pks-session-pack" aria-hidden>
                    {art ? <img className="pks-session-pack-art" src={art} alt="" decoding="sync" draggable={false} /> : <span className="pks-session-pack-art pks-session-pack-none" />}
                    <span className="pks-session-pack-name">{r.pack.name}</span>
                  </div>
                  <ul className="pks-session-grid">
                    {r.cards.map((c, i) => (
                      <li key={i} className="pks-session-tile" aria-label={cardLabel(c)}>
                        <span className="pks-session-face" aria-hidden><PackFace card={c} phase="tray" still /></span>
                        {equip && <EquipButton card={c} equip={equip} onWorn={() => setWorn((n) => n + 1)} />}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        </div>
        {/* always laid out (only its opacity changes), so reaching the bottom never moves the button under it */}
        <div className={`pks-session-cue${edge.more ? ' pks-session-cue-on' : ''}`} aria-hidden>Scroll for more</div>
        <button type="button" className="crate-btn pressable pks-session-back" ref={backRef} onClick={onClose}>Return to shop</button>
      </div>
    </div>,
    stageHost(),
  );
}

function cardLabel(c: PackCard): string {
  const name = rewardPreview(c.rewardId).label.name;
  return c.duplicate ? `${name}, duplicate, +${c.duplicate.aether} Aether` : `${name}, new`;
}

/**
 * A card's Equip / Assign emote, under every card the player can wear, a duplicate included (they own it either way; owner
 * 2026-12-04: "we need the option to equip under each card"). A card with nothing to wear keeps the button's room, so every
 * row lines up.
 */
function EquipButton({ card, equip, onWorn }: { card: PackCard; equip: PackEquip; onWorn: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const st = equip.state(card, true);
  if (!st) return <span className="pks-session-equip-none" aria-hidden />;
  const name = rewardPreview(card.rewardId).label.name;
  const label = st === 'assign' ? 'Assign emote' : st === 'equipped' ? 'Equipped' : busy ? 'Equipping' : failed ? 'Try again' : 'Equip';
  return (
    <button type="button" className={`crate-btn crate-btn-quiet pressable pks-session-equip${st === 'equipped' ? ' pkop-equip-on' : ''}`}
            disabled={st === 'equipped' || busy}
            aria-label={st === 'assign' ? `Assign ${name} in your emotes` : st === 'equipped' ? `${name} is equipped` : `Equip ${name}`}
            onClick={() => {
              if (st === 'assign') { equip.assignEmote?.(); return; }
              setBusy(true); setFailed(false);
              void equip.equip(card, true).then((ok) => { setBusy(false); if (ok) onWorn(); else setFailed(true); });
            }}>
      {label}
    </button>
  );
}
