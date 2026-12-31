/**
 * THREE BECOME ONE, the pure half: where each copy leaves from (R-FX-TRIPLE-BRAID-01).
 *
 * The hard part is WHERE the copies were: the sim consumes them inside the commit that tells the UI a triple happened, so by the time
 * anything can react they are already off the screen. Hence a snapshot taken on the previous commit (`snapshotGildCandidates`) and
 * resolved here (`gildSets`).
 *
 * Kept free of layout and of Pixi so every rule below is unit-tested; `gildBraid/braidFx.ts` is the side-effect half.
 */

export interface Pt { x: number; y: number }

/** Where a copy stood, and its card if the player could see it there: a copy of it stands on until it turns to light. */
export interface GildSource extends Pt { el?: HTMLElement; hand?: boolean; w?: number; h?: number }
/** One card's last place on screen, plus what it was — a triple is matched by `cardId`. */
export interface GildSnap extends GildSource { cardId: string }
/** A copy that was made and used up in one action (bought, picked from a Discover, given by an Ale): it was never in a row, but the
 *  player saw it somewhere. */
export interface GildCopy { cardId?: string; at: GildSource }

const only = ({ x, y, el, hand, w, h }: GildSource): GildSource => (el ? { x, y, el, hand, w, h } : { x, y });
/**
 * Where each consumed copy stood, in layout order, ALWAYS exactly `need` long.
 *
 * Three sources, in this order:
 *   1. copies that were on screen last commit and are gone now (hand and board);
 *   2. `copies`: the one bought or picked, whose place is where the player last saw it;
 *   3. for anything still missing (an effect made it and the triple used it up in the same commit), places spread around `unseen` so no
 *      two lights start on top of each other.
 *
 * `present` is every uid still on the hand or board: a copy still there was not part of the triple (a fourth copy). `used` and `copies`
 * carry over from one set to the next, so two sets never share a copy.
 */
export function resolveGildSources(a: {
  prev: ReadonlyMap<string, GildSnap>;
  present: ReadonlySet<string>;
  cardId: string;
  need: number;
  copies?: GildCopy[];
  used?: Set<string>;
  unseen: Pt;
  /** Horizontal gap between padded points, px. */
  spread?: number;
}): GildSource[] {
  const need = Math.max(0, Math.floor(a.need)), used = a.used ?? new Set<string>(), copies = a.copies ?? [];
  const out: GildSource[] = [];
  for (const [uid, s] of a.prev) {
    if (out.length >= need) break;
    if (s.cardId !== a.cardId || a.present.has(uid) || used.has(uid)) continue;
    used.add(uid);
    out.push(only(s));
  }
  while (out.length < need) {
    const i = copies.findIndex((c) => c.cardId === a.cardId || c.cardId === undefined);
    if (i < 0) break;
    out.push(only(copies.splice(i, 1)[0]!.at));
  }
  const pad = need - out.length;
  const spread = a.spread ?? 100;
  for (let i = 0; i < pad; i++) out.push({ x: a.unseen.x + (i - (pad - 1) / 2) * spread, y: a.unseen.y });
  return out;
}

interface Held { uid: string; cardId: string; golden?: boolean }
/**
 * The Gilded cards this commit MADE, first to last: every one, not only the first (two sets can finish in one action). A Gilded card can
 * also arrive as a gift in the same commit, so with more new ones than `made`, those whose copies are seen to have gone come first.
 */
export function freshGilds<C extends Held>(a: { onScreen: readonly C[]; before: (uid: string) => boolean; made: number; prev: ReadonlyMap<string, GildSnap> }): C[] {
  const golds = a.onScreen.filter((c) => c.golden && !a.before(c.uid));
  if (golds.length <= a.made) return golds;
  const here = new Set(a.onScreen.map((c) => c.uid));
  const gone = (id: string): number => [...a.prev].filter(([uid, s]) => s.cardId === id && !here.has(uid)).length;
  const kept = new Set([...golds].sort((x, y) => gone(y.cardId) - gone(x.cardId)).slice(0, Math.max(0, a.made)));
  return golds.filter((c) => kept.has(c));
}
/** Every set of this commit, each with its own copies. */
export function gildSets(a: {
  golds: readonly Held[]; prev: ReadonlyMap<string, GildSnap>; onScreen: readonly Held[]; need: (cardId: string) => number; copies: readonly GildCopy[]; unseen: Pt;
}): { uid: string; sources: GildSource[] }[] {
  const present = new Set(a.onScreen.map((c) => c.uid)), used = new Set<string>(), copies = [...a.copies];
  return a.golds.map((g) => ({ uid: g.uid, sources: resolveGildSources({ prev: a.prev, present, cardId: g.cardId, need: a.need(g.cardId), copies, used, unseen: a.unseen }) }));
}

/** The shape of a def this module reads — structural, so it needs no runtime import of the FX engine. */
interface TimedLayer { anchor: string; at: number; travelMs?: number; stagger?: number }

/**
 * When the `gild-trail` def's LAST trail lands (the Ancients' pick still plays it; the triple itself does not).
 *
 * Read off the def rather than hard-coded so it follows whatever the owner tunes in the workbench: the landing
 * (`target`-anchored) layer's `at` if the def has one, else the end of the `travel`, each shifted by its
 * per-copy `stagger` for the last copy. A def with neither reveals at once.
 */
export function gildArrivalMs(def: { layers: readonly TimedLayer[] } | undefined, lastIndex: number): number {
  if (!def) return 0;
  const i = Math.max(0, lastIndex);
  const shifted = (l: TimedLayer, t: number): number => t + (l.stagger ?? 0) * i;
  const landings = def.layers.filter((l) => l.anchor === 'target');
  if (landings.length) return Math.max(...landings.map((l) => shifted(l, l.at)));
  const travels = def.layers.filter((l) => l.anchor === 'travel');
  if (travels.length) return Math.max(...travels.map((l) => shifted(l, l.at + (l.travelMs ?? 0))));
  return 0;
}

/**
 * The centres worth remembering this commit, keyed by uid.
 *
 * Only cards that could be part of the NEXT triple: a `cardId` already held `need - 1` times (not counting
 * golden copies, which cannot triple again). For a normal three-copy gild that is only your pairs, so this is
 * usually zero to four rect reads per render rather than the whole hand and board.
 */
export function snapshotGildCandidates(
  cards: readonly { uid: string; cardId: string; golden?: boolean }[],
  need: number | ((cardId: string) => number),
  measure: (uid: string) => GildSource | null,
): Map<string, GildSnap> {
  const held = new Map<string, number>();
  for (const c of cards) if (!c.golden) held.set(c.cardId, (held.get(c.cardId) ?? 0) + 1);
  const out = new Map<string, GildSnap>();
  for (const c of cards) {
    if (c.golden || (held.get(c.cardId) ?? 0) < (typeof need === 'number' ? need : need(c.cardId)) - 1) continue;
    const p = measure(c.uid);
    if (p) out.set(c.uid, { cardId: c.cardId, ...only(p) });
  }
  return out;
}
