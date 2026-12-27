/**
 * THE SHARDS SET INTO THE CORE (owner 2026-12-27: "I liked the way we were adding shards onto the core itself at the
 * bottom ... with mouse over so it keeps the text itself cleaner"). A row of round sockets along the Core's bottom edge.
 * Before it awakens there are six, one for each Shard still to come, so the row is also the count toward the Awakening.
 * After that it is one socket for each kind, with a number when it holds more than one. Hovering a socket reads that
 * Shard with today's numbers; the card's own text only has the Core's own line and its Awakening.
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { CoreState } from '@game/core';
import { CORE_AWAKEN_AT } from '@game/content';
import { artFor } from './art';
import { coreShardRows } from './heroMinionText';
import { MdText } from './MdText';
import { rectToStage, stageHost, stageViewport } from './stage';

const TIP_W = 200; // stage px, the width of `.shardtip`

export function CoreShards({ core, onTip }: { core: CoreState; onTip?: (open: boolean, card: HTMLElement | null) => void }): JSX.Element {
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const rows = coreShardRows(core);
  const total = rows.reduce((a, r) => a + r.count, 0);
  const waiting = core.awake.length === 0;
  const single = waiting && total <= CORE_AWAKEN_AT;
  const held = single ? rows.flatMap((r) => Array.from({ length: r.count }, (_, i) => ({ ...r, key: `${r.id}${i}`, badge: 0 })))
    : rows.map((r) => ({ ...r, key: r.id, badge: r.count > 1 ? r.count : 0 }));
  const empty = single ? CORE_AWAKEN_AT - held.length : 0;
  const shown = tip && rows.find((r) => r.id === tip.id);
  const label = waiting ? `${Math.min(total, CORE_AWAKEN_AT)} of ${CORE_AWAKEN_AT} Shards to the Awakening` : `${total} Shards`;
  return (
    <span className={`coreshards${held.length > 6 ? ' many' : ''}`} role="group" aria-label={label}>
      {held.map((r) => (
        <span
          key={r.key} className="cshard" aria-label={r.name}
          onMouseEnter={(e) => {
            const b = rectToStage(e.currentTarget.getBoundingClientRect());
            setTip({ id: r.id, x: Math.max(TIP_W / 2 + 8, Math.min(stageViewport().w - TIP_W / 2 - 8, b.left + b.width / 2)), y: b.top + b.height });
            onTip?.(true, e.currentTarget.closest<HTMLElement>('.card'));
          }}
          onMouseLeave={(e) => { setTip(null); onTip?.(false, e.currentTarget.closest<HTMLElement>('.card')); }}
        >
          <img decoding="sync" src={artFor(r.id)} alt="" draggable={false} />
          {r.badge > 0 && <b>{r.badge}</b>}
        </span>
      ))}
      {Array.from({ length: empty }, (_, i) => <span key={`e${i}`} className="cshard empty" aria-hidden="true" />)}
      {tip && shown && createPortal(
        <div className="shardtip kwbox kwbox-shard" role="tooltip" style={{ left: tip.x, top: tip.y }}>
          <div className="kwbox-name">{shown.name}{shown.count > 1 ? ` x${shown.count}` : ''}</div>
          <div className="kwbox-def"><MdText text={shown.text} /></div>
        </div>, stageHost(),
      )}
    </span>
  );
}
