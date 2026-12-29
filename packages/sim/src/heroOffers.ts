/**
 * THE "CHOOSE 1 OF 3" CARDS OF THE TWO HERO MINIONS (owner 2026-12-26): The Storyteller's turn 1 adventure, Nexus's
 * Awakening and Discovered Shard, and Inventor's Equipment. They ride `RunState.questOffer`, so the modal guard, the clock, the bots and the
 * replay treat them like any Quest pick; an id with a `:` is one of these (`story:dragon`, `core:mirror`, `equip:loupe`).
 * One shows at a time: with another pick open, an offer waits in `heroOffers` and opens when that one closes.
 */
import { modalOpen } from './recruit';
import type { RunState } from './state';

export type HeroOfferKind = 'story' | 'core' | 'equip' | 'shard';
export function heroOfferOf(id: string): { kind: HeroOfferKind; id: string } | undefined {
  const at = id.indexOf(':');
  return at < 0 ? undefined : { kind: id.slice(0, at) as HeroOfferKind, id: id.slice(at + 1) };
}
export function queueHeroOffer(state: RunState, kind: HeroOfferKind, ids: readonly string[]): void {
  if (ids.length === 0) return;
  const offer = ids.map((id) => `${kind}:${id}`);
  if (modalOpen(state)) (state.heroOffers ??= []).push(offer); else state.questOffer = offer;
}
/** Open the next waiting one. True when it opened. */
export function openNextHeroOffer(state: RunState): boolean {
  if (!state.heroOffers?.length || modalOpen(state)) return false;
  state.questOffer = state.heroOffers.shift();
  if (state.heroOffers.length === 0) state.heroOffers = undefined;
  return true;
}
