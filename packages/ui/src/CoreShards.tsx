/**
 * THE SHARDS SET INTO THE CORE (owner 2026-12-27: "I liked the way we were adding shards onto the core itself at the bottom"). A row of round
 * sockets along the Core's bottom edge. Before it awakens there are six, one for each Shard still to come, so the row is also the count toward
 * the Awakening. After that it is one socket for each kind, with a number when it holds more than one. They are only a count: what the Shards do
 * is on the panel beside the hovered Core (owner 2026-12-28: they "dont need to be on a mouseover").
 */
import type { CoreState } from '@game/core';
import { CORE_AWAKEN_AT } from '@game/content';
import { artFor } from './art';
import { coreSockets } from './heroMinionText';

export function CoreShards({ core }: { core: CoreState }): JSX.Element {
  const { held, empty, total } = coreSockets(core);
  const label = core.awake.length === 0 ? `${Math.min(total, CORE_AWAKEN_AT)} of ${CORE_AWAKEN_AT} Shards to the Awakening` : `${total} Shards`;
  return (
    <span className={`coreshards${held.length > 6 ? ' many' : ''}`} role="group" aria-label={label}>
      {held.map((r) => (
        <span key={r.key} className="cshard" aria-label={r.name}>
          <img decoding="sync" src={artFor(r.id)} alt="" draggable={false} />
          {r.badge > 0 && <b>{r.badge}</b>}
        </span>
      ))}
      {Array.from({ length: empty }, (_, i) => <span key={`e${i}`} className="cshard empty" aria-hidden="true" />)}
    </span>
  );
}
