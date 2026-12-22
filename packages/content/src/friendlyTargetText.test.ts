import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from './index';
import { ARCHIVED_CARDS } from './cards/archive';

// R-TEXT-TARGETFRIENDLY-01 (owner report 2026-12-21, Eyes of Aresmar): a card that can only target your own minions
// (`target: 'friendly'`) says "friendly" where its text names the target. A bare "a minion" reads as "Shop minions
// too", which is what a `target: 'any'` card means (R-TARGET-PROMPT-01). Tribe-limited picks name their tribe instead
// (R-TEXT-TARGETTRIBE-01), so they are not swept here. Archived cards sit in no pool and are not swept either.

/** Friendly-only cards that still print a bare "a minion", fixed one at a time. Shrink only: never add a card here. */
const KNOWN_GAPS = new Set<string>([
  'laststand',
  'executionersedge',
  'fieldmaneuvers',
  'sp_flutter',
  'warding-ruby',
  'splintered-ruby',
  'dark-ruby',
]);

const bareMinion = /\ba (?:\*\*[^*]+\*\* )?minion\b/i;

const archived = new Set(ARCHIVED_CARDS.map((d) => d.id));

const friendlyOnly = Object.values(CARD_INDEX).filter(
  (d) => d.target === 'friendly' && !d.targetTribe && !!d.text && !archived.has(d.id),
);

describe('friendly-only targets say "friendly" (R-TEXT-TARGETFRIENDLY-01)', () => {
  it('Eyes of Aresmar names a friendly minion', () => {
    expect(CARD_INDEX['aresmar']!.text).toBe('Make a friendly **Tier 4 or lower** minion **Golden**.');
  });

  it('no friendly-only card prints a bare "a minion" outside the shrinking gap list', () => {
    const offenders = friendlyOnly
      .filter((d) => bareMinion.test(d.text!) && !/friendly/i.test(d.text!))
      .map((d) => d.id)
      .filter((id) => !KNOWN_GAPS.has(id));
    expect(offenders).toEqual([]);
  });

  it('every gap-list card still exists and still has the gap (delete it from the list once fixed)', () => {
    const stale = [...KNOWN_GAPS].filter((id) => {
      const d = CARD_INDEX[id];
      return !d || d.target !== 'friendly' || !bareMinion.test(d.text ?? '') || /friendly/i.test(d.text ?? '');
    });
    expect(stale).toEqual([]);
  });
});
