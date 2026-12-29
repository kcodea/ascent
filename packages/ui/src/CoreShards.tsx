/**
 * THE SHARDS SET INTO THE CORE (owner 2026-12-27: "I liked the way we were adding shards onto the core itself at the bottom"). A row of round
 * sockets along the Core's bottom edge. Before it awakens there are six, one for each Shard still to come, so the row is also the count toward
 * the Awakening. After that it is one socket for each kind, with a number when it holds more than one. Pointing at one says what those Shards
 * give (owner 2026-12-29: "Allow the player to mouseover that to see the specific buff the shards are giving"); a finger taps it.
 */
import { type CSSProperties, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CoreState } from '@game/core';
import { CORE_AWAKEN_AT } from '@game/content';
import { artFor } from './art';
import { coreSockets, socketTip } from './heroMinionText';
import { MdText } from './MdText';
import { rectToStage, stageHost, stageViewport } from './stage';
import { TipPanel } from './TipPanel';
import { lastPointerWasTouch } from './touchInput';

/** The widest the tip gets, stage px (`.cshard-pop`). */
const TIP_W = 250;

export function CoreShards({ core, low, off, onTip }: {
  core: CoreState;
  /** Something else sits right under the card (its counter): the row goes below it. */
  low?: boolean;
  /** No tips now (it is being dragged). */
  off?: boolean;
  /** The pointer is on a socket (the card's own hover reveal gives way), or has left it. */
  onTip?: (on: boolean) => void;
}): JSX.Element {
  const { held, empty, total } = coreSockets(core);
  const [tip, setTip] = useState<{ id: string; x: number; top: number; arrow: number } | null>(null);
  const label = core.awake.length === 0 ? `${Math.min(total, CORE_AWAKEN_AT)} of ${CORE_AWAKEN_AT} Shards to the Awakening` : `${total} Shards`;
  const open = (id: string, el: Element): void => {
    const r = rectToStage(el.getBoundingClientRect()), mid = r.left + r.width / 2, half = TIP_W / 2, x = Math.max(half + 8, Math.min(stageViewport().w - half - 8, mid));
    setTip({ id, x, top: r.top + r.height + 10, arrow: mid - x });
    onTip?.(true);
  };
  const shut = (): void => { setTip(null); onTip?.(false); };
  useEffect(() => { if (off) setTip(null); }, [off]);
  // Opened by a tap: the next touch anywhere puts it away.
  const shown = tip !== null;
  useEffect(() => {
    if (!shown) return undefined;
    const gone = (): void => setTip(null);
    window.addEventListener('pointerdown', gone, true);
    return () => window.removeEventListener('pointerdown', gone, true);
  }, [shown]);
  const on = (id: string): Pick<JSX.IntrinsicElements['span'], 'onMouseEnter' | 'onMouseLeave' | 'onClick'> => ({
    onMouseEnter: (e) => { if (!off && !lastPointerWasTouch()) open(id, e.currentTarget); },
    onMouseLeave: () => { if (!lastPointerWasTouch()) shut(); },
    onClick: (e) => { if (lastPointerWasTouch()) { e.stopPropagation(); open(id, e.currentTarget); } },
  });
  const says = tip && !off ? socketTip(tip.id, core) : null;
  return (
    <span className={`coreshards${held.length > 6 ? ' many' : ''}${low ? ' low' : ''}`} role="group" aria-label={label}>
      {held.map((r) => (
        <span key={r.key} className="cshard" aria-label={`${r.name}: ${r.text.replace(/\*\*/g, '')}`} {...on(r.id)}>
          <img decoding="sync" src={artFor(r.id)} alt="" draggable={false} />
          {r.badge > 0 && <b>{r.badge}</b>}
        </span>
      ))}
      {Array.from({ length: empty }, (_, i) => <span key={`e${i}`} className="cshard empty" {...on('')} />)}
      {tip && says && createPortal(
        <div className="cshard-pop" style={{ left: tip.x, top: tip.top }}>
          <TipPanel title={says.title} arrow="up" style={{ '--atip-arrow-x': `calc(50% + ${tip.arrow.toFixed(1)}px)` } as CSSProperties}><MdText text={says.text} /></TipPanel>
        </div>, stageHost())}
    </span>
  );
}
