import { holdWard } from './wardHold';

/**
 * WHICH WARDS ARE MID-EFFECT (R-FX-WARD-SNAP-01). A card's own Ward stays hidden while its arrival (or its break) is being
 * drawn, and exactly one effect owns that at a time: a Ward broken while it is still forming drops the forming one, and a
 * Ward that comes straight back takes over from the break. Kept apart from the primitive so nothing here loads Pixi.
 */
interface Owner { /** Stop drawing: a newer effect has this Ward. A break has none; its pieces fly on over a Ward that comes straight back. */ cancel?: () => void }
const owners = new Map<string, Owner>();
/** Minions whose Ward is still travelling to them. */
const flying = new Map<string, { token: symbol; until: number }>();
/** What is still to be heard of a Ward that is forming. */
const sounds = new Map<string, () => void>();
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

/** An effect takes over `uid`'s Ward: whatever was drawing it stops, and the card's own stays hidden for up to `ms`. */
export function claimWard(uid: string, owner: Owner, ms: number): void {
  const was = owners.get(uid);
  owners.set(uid, owner);
  if (was && was !== owner) was.cancel?.();
  holdWard(uid, ms);
}

/** Hand the Ward back to the card. Does nothing when a newer effect has it. `broken`: there is no Ward to show again, and
 *  the frame that says so may still be on its way, so it stays hidden until its hold runs out. */
export function releaseWard(uid: string, owner: Owner, broken = false): void {
  if (owners.get(uid) !== owner) return;
  owners.delete(uid);
  if (!broken) holdWard(uid, 0);
}

/** A Ward leaves its giver for `uid`, due within `ms`. The token says whether that flight is still the one to land. A flight
 *  that never lands (its timers went with a seek) is forgotten once it is overdue. */
export function wardLeaves(uid: string, ms: number): symbol {
  const token = Symbol(uid);
  flying.set(uid, { token, until: now() + ms + 500 });
  return token;
}
export const wardInFlight = (uid: string): boolean => (flying.get(uid)?.until ?? -1) >= now();
/** True once per flight: false when the Ward was broken (or its minion fell) on the way, or a later one replaced it. */
export function wardLands(uid: string, token: symbol): boolean {
  if (flying.get(uid)?.token !== token) return false;
  flying.delete(uid);
  return true;
}
/** The rest of the sounds of `uid`'s arriving Ward, to be dropped if it breaks first. */
export function wardSounding(uid: string, stop: () => void): void { sounds.set(uid, stop); }
/** The Ward is gone: nothing more of its arrival lands or sounds. */
export function wardLost(uid: string): void {
  flying.delete(uid);
  sounds.get(uid)?.();
  sounds.delete(uid);
}

/** A Ward about to melt: where it stood as its minion was sold (screen px). */
export interface MeltSeat { x: number; y: number; w: number; tilt: number; resilient: boolean }
const melts = new Map<string, MeltSeat>();
export const noteMelt = (key: string, at: MeltSeat): void => { melts.clear(); melts.set(key, at); };
export const meltSeat = (key: string | null): MeltSeat | null => (key ? melts.get(key) ?? null : null);

/** The board these belong to has gone (`dropBoardFx`). */
export function clearWardSnaps(): void { flying.clear(); sounds.clear(); }
