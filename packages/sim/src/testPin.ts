import { afterAll, beforeAll } from 'vitest';
import { SETS, liveSets, type SetId } from '@game/content';
import { CONFIG } from './config';

/**
 * Pin a test FILE to the set-1 era: set 1 active, quests on, the universal Runeforge off.
 *
 * Set 2 went live on 2026-07-31 (set 1 disabled, `questsEnabled` off, `runeforgeEnabled` on), which changed
 * what `createRun` pins and which turns open quest/forge overlays. The legacy suites test set-1 CONTENT and
 * the quest-era run loop — mechanics that are still shipped and must keep working for set-1 replays and the
 * eventual set rotation — so they pin the era they were written for rather than being rewritten against a
 * pool that no longer contains their fixture cards.
 *
 * Safe to mutate module state here: vitest isolates test FILES in separate workers, so a pin never leaks
 * into another file. Call at the top of the file, outside any `describe`.
 */
export function pinSet1Era(): void {
  let prev: { live: SetId[]; quests: boolean; forge: boolean } | undefined;
  beforeAll(() => {
    // Set 1 ALONE: with two sets live a new game rolls between them (`liveSetFor`, R-SEASON-02).
    prev = { live: liveSets().map((d) => d.id), quests: CONFIG.questsEnabled, forge: CONFIG.runeforgeEnabled };
    for (const d of Object.values(SETS)) d.enabled = d.id === 'set1';
    CONFIG.questsEnabled = true;
    CONFIG.runeforgeEnabled = false;
  });
  afterAll(() => {
    if (!prev) return;
    for (const d of Object.values(SETS)) d.enabled = prev.live.includes(d.id);
    CONFIG.questsEnabled = prev.quests;
    CONFIG.runeforgeEnabled = prev.forge;
  });
}

/** Pin a test FILE to one live set: for suites about that set's cards, or that need its tribes in every game. With several
 *  sets live a new game rolls between them (R-SEASON-02), so a suite that means one set has to say so. */
export function pinLiveSet(id: SetId): void {
  let prev: SetId[] | undefined;
  beforeAll(() => {
    prev = liveSets().map((d) => d.id);
    for (const d of Object.values(SETS)) d.enabled = d.id === id;
  });
  afterAll(() => { if (prev) for (const d of Object.values(SETS)) d.enabled = prev.includes(d.id); });
}
