/**
 * THE CORE'S FACE (owner 2026-12-26: "the awakened version doesnt even show right now"): an awakened Core wears its Awakening's picture and name
 * on every surface, because `Card` itself asks here. On the Shop board a change plays its own scene first (`coreShard/`), and the
 * card keeps its old face and numbers until the Shard is in (R-FX-CORE-SHARD-01).
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { CoreState } from '@game/core';
import { CORE_AWAKEN_AT, CORE_AWAKENING_INDEX } from '@game/content';
import type { CardView } from './Card';
import { questArt } from './art';
import { coreSockets } from './heroMinionText';
import type { Learned } from './coreShard/coreCard';
import { playAwakening, playShards, type ShardIn, warmCoreShards } from './coreShard/coreShardFx';

export const coreAwakeningArt = (id: string): string | undefined => questArt(`core_${id}`);

/** How many Shards the Core on this board holds. */
export const shardsInCore = (board: readonly { core?: CoreState }[]): number => Object.values(board.find((c) => c.core)?.core?.shards ?? {}).reduce((a, n) => a + n, 0);
/** More new Shards than this in one step is a restored or edited run, not a purchase. */
const MOST = 4;
/** What changed on the Core: the Shards added, or the Awakening it just got. Null: nothing to play. */
export function coreChange(was: CoreState | undefined, now: CoreState | undefined): { shards: string[] } | { awake: string } | null {
  if (!was || !now || was === now) return null;
  const woke = now.awake[now.awake.length - 1];
  if (woke !== undefined && !was.awake.includes(woke)) return { awake: woke };
  const shards = Object.entries(now.shards).flatMap(([id, n]) => Array.from({ length: Math.max(0, n - (was.shards[id] ?? 0)) }, () => id));
  return shards.length > 0 && shards.length <= MOST ? { shards } : null;
}
/** The Shards that come back out: one of each kind first, then the rest, up to six. */
export function coreFed(core: CoreState): string[] {
  const held = Object.entries(core.shards).filter(([, n]) => n > 0);
  return [...held.map(([id]) => id), ...held.flatMap(([id, n]) => Array.from({ length: n - 1 }, () => id))].slice(0, 6);
}

/** What a Pulse, Battle or Ember Shard taught the Core, with the number it is at now. */
export function learnedFrom(id: string, now: CoreState): Learned | undefined {
  const n = now.given?.[id] ?? 0, both = `+${n}/+${n}`;
  if (id === 'shard_pulse') return { mech: 'endTurn', name: 'End of Turn', gain: now.everyMinion ? `+${now.pulse}/+${now.pulse}` : `+${now.pulse}` };
  return id === 'shard_battle' ? { mech: 'rally', name: 'Rally', gain: both } : id === 'shard_ember' ? { mech: 'echo', name: 'Echo', gain: both } : undefined;
}
/** The Core after each of these Shards, and the socket each one goes in. `now`: the Core with all of them in, for what the last of each taught it. */
export function shardSteps(was: CoreState, ids: readonly string[], now?: CoreState): { cores: CoreState[]; ins: ShardIn[] } {
  const cores: CoreState[] = [], ins: ShardIn[] = [];
  let core = was;
  for (const [i, id] of ids.entries()) {
    core = { ...core, shards: { ...core.shards, [id]: (core.shards[id] ?? 0) + 1 } };
    const { held, empty, single } = coreSockets(core);
    cores.push(core);
    ins.push({ id, at: held.map((r) => r.id).lastIndexOf(id), n: held.length + empty, fills: single && empty === 0 && held.length === CORE_AWAKEN_AT });
    if (ins[i]!.fills) ins[i]!.row = held.map((r) => r.id);
    const learned = now && i === ids.lastIndexOf(id) ? learnedFrom(id, now) : undefined;
    if (learned) ins[i]!.learned = learned;
  }
  return { cores, ins };
}

export function useCoreFace(given: CardView, uid: string | undefined, onBoard: boolean): CardView {
  const seen = useRef(given); // the last view whose change has been played
  const waiting = useRef<CardView[]>([]); // the face before each scene still on its way
  const [, again] = useState(0);
  const has = given.core !== undefined;
  useLayoutEffect(() => { if (has && onBoard) warmCoreShards(); }, [has, onBoard]);
  useLayoutEffect(() => {
    const was = seen.current;
    seen.current = given;
    if (!has || !onBoard || !uid) return;
    const change = coreChange(was.core, given.core);
    if (!change) return;
    const el = document.querySelector<HTMLElement>(`[data-zone="warband"] .card[data-uid="${uid}"]`);
    // The face it keeps until the scene is in. Its sockets fill one by one before that, as each Shard lands (`onSet`).
    const old = { ...was };
    const steps = 'shards' in change ? shardSteps(was.core!, change.shards, given.core) : null;
    const land = el === null ? null : steps === null ? playAwakening(el, coreFed(given.core!), (change as { awake: string }).awake)
      : playShards(el, steps.ins, (i) => { old.core = steps.cores[i]!; flushSync(() => again((n) => n + 1)); /* on screen now: its socket pops next */ });
    if (land !== null) {
      waiting.current.push(old);
      setTimeout(() => { waiting.current.shift(); again((n) => n + 1); }, land);
    } else again((n) => n + 1);
  }, [given]);
  if (!has) return given;
  // In the render that brings the change, before its scene is asked for, the old face already stays.
  const card = waiting.current[0] ?? (onBoard && uid && coreChange(seen.current.core, given.core) ? seen.current : given);
  const awake = card.core?.awake[0];
  return awake ? { ...card, name: CORE_AWAKENING_INDEX[awake]?.name ?? card.name, artUrl: coreAwakeningArt(awake) ?? card.artUrl } : card;
}
