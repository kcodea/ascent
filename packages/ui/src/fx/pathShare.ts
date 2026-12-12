/**
 * One layer telling its SIBLINGS where its path runs (owner 2026-12-10, "Yes, build it": the lens band following a
 * Beam's own arc).
 *
 * A Beam bends by its own `arc` (and rolls a random one per cast), which no other layer can know: the travel arc a
 * layer is handed (`FxContext.travel`) is a different curve. So the Beam PUBLISHES the path it is actually drawing,
 * keyed by the effect's root container, and a layer that wants to lie on it (`lens`, shape `band`, Follow = beam)
 * reads it from there. Nothing here draws, and nothing allocates per frame: the publisher mutates one record.
 *
 * One path per effect: the FIRST layer to publish owns the slot until it is destroyed, so in an effect with two
 * Beams a follower lies on the first.
 */
export interface SharedPath {
  owner: object;
  /** Ends, in the effect's own (container) space. */
  sx: number; sy: number; tx: number; ty: number;
  /** The Beam's bend: the midpoint's sideways offset as a share of the length, signed (`BeamShape.arc`). */
  arc: number;
  /** How far along the path the head has reached, 0..1. */
  reach: number;
}

const paths = new WeakMap<object, SharedPath>();

export function publishPath(root: object | undefined, owner: object, sx: number, sy: number, tx: number, ty: number, arc: number, reach: number): void {
  if (!root) return;
  let p = paths.get(root);
  if (!p) { p = { owner, sx, sy, tx, ty, arc, reach }; paths.set(root, p); return; }
  if (p.owner !== owner) return;
  p.sx = sx; p.sy = sy; p.tx = tx; p.ty = ty; p.arc = arc; p.reach = reach;
}

export function readPath(root: object | undefined): SharedPath | undefined {
  return root ? paths.get(root) : undefined;
}

export function retirePath(root: object | undefined, owner: object): void {
  if (root && paths.get(root)?.owner === owner) paths.delete(root);
}
