import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { shoutGainImprovingText } from './cardText';
import { liveCardText, type LiveTextParams } from './instView';
import { artFor } from './art';

/**
 * CASCADES, DEMONS + DRAGONS (owner batch 2026-11-29): the live-text surfaces. `liveCardText` is the one chain
 * the Shop, board, hand, Discover and end screen read, and the combat `Unit` threads the same per-instance fields
 * (`summonBonus`, the Quest progress) into it. The mechanics are pinned in
 * `packages/sim/src/cascadesDemonsDragons.test.ts`.
 */
const base: LiveTextParams = {
  tier: 1, golden: false,
  spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0,
  spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0,
  undeadBuyAtk: 0, soulsmanGold: 0,
};

describe('Sunscale prints the gain a Shout gives it right now', () => {
  it('the printed base until it improves, then (base + its tally) x golden; the improve step never changes', () => {
    expect(shoutGainImprovingText('d2_sunscale', false, 0)).toBeNull();
    expect(liveCardText('d2_sunscale', base).text).toBe(CARD_INDEX['d2_sunscale']!.text);
    const live = liveCardText('d2_sunscale', { ...base, summonBonus: 4 }).text;
    expect(live).toBe('After you trigger a **Shout**, this gains {{+6/+6}}. When you play **4 cards**, improve this by **+2/+2**.');
    const gilded = liveCardText('d2_sunscale', { ...base, summonBonus: 4, golden: true }).goldenText;
    expect(gilded).toBe('After you trigger a **Shout**, this gains {{+12/+12}}. When you play **4 cards**, improve this by **+4/+4**.');
    expect(shoutGainImprovingText('d2_embermouth', false, 4), 'only the improving effect').toBeNull();
  });
});

describe('the Quest cards print no counter in their text (the tally carries it), and "complete" once paid', () => {
  const QUESTS: [string, number][] = [['dm_smallprint', 4], ['dm_moshmellows', 5], ['dm_sparky', 10], ['d2_towncrier', 3], ['d2_flashover', 12]];
  // Owner 2026-11-30: "quest minions dont need to show the x/y in the body since they will have a tracker at the
  // bottom". The text is the printed card text at every count; the Quest tally under the minion shows n/N.
  it.each(QUESTS)('%s prints its own text at any count, and no (n/%i)', (id, goal) => {
    const def = CARD_INDEX[id]!;
    expect(liveCardText(id, base).text).toBe(def.text);
    const mid = liveCardText(id, { ...base, minionQuestProgress: goal - 1 }).text;
    expect(mid).toBe(def.text);
    expect(liveCardText(id, { ...base, golden: true, minionQuestProgress: 1 }).goldenText).not.toContain(`1/${goal}`);
    // Only a QUEST minion reads "complete" once paid; an Evolve minion (Sparky, Earphones, Suulo since 2026-12-19) is never
    // paid-and-kept: it becomes its new form, so its own text never changes.
    const evolve = def.quest!.reward.kind === 'evolve';
    expect(liveCardText(id, { ...base, minionQuestProgress: goal, minionQuestDone: true }).text).toBe(evolve ? def.text : '**Quest:** complete.');
  });
  it('an evolved form prints its own text, with no Quest line', () => {
    for (const id of ['dm_pitlord', 'd2_herald', 'd2_flashover_lit']) {
      expect(liveCardText(id, { ...base, minionQuestProgress: 3 }).text).toBe(CARD_INDEX[id]!.text);
    }
  });
});

describe('the new cards wear their art (wired 2026-11-30, Final Picks 2026-12-14)', () => {
  it("each resolves to an art file, and Flashover's becomes-form wears its own art, not Suulo's", () => {
    for (const id of ['dm_smallprint', 'dm_hellfiretyrant', 'dm_pitlord', 'd2_spark', 'd2_sunscale', 'd2_flashover_lit']) {
      expect(artFor(id), id).toBeTruthy();
    }
    expect(artFor('d2_flashover_lit')).not.toBe(artFor('d2_flashover'));
  });
});
