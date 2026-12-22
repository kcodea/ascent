import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from './index';
import { ARCHIVED_CARDS } from './cards/archive';

// R-TEXT-TARGETFRIENDLY-01 (owner report 2026-12-21, Eyes of Aresmar): a card that can only target your own minions
// (`target: 'friendly'`) says "friendly" where its text names the target. A bare "a minion" reads as "Shop minions
// too", which is what a `target: 'any'` card means (R-TARGET-PROMPT-01). Tribe-limited picks name their tribe instead
// (R-TEXT-TARGETTRIBE-01), so they are not swept here. Archived cards sit in no pool and are not swept either.

const bareMinion = /\ba (?:\*\*[^*]+\*\* )?minion\b/i;

const archived = new Set(ARCHIVED_CARDS.map((d) => d.id));

const friendlyOnly = Object.values(CARD_INDEX).filter(
  (d) => d.target === 'friendly' && !d.targetTribe && !!d.text && !archived.has(d.id),
);

/** The eight cards fixed on 2026-12-21: each said a bare "a minion" while only ever targeting your own. */
const FIXED_20261221: Record<string, string> = {
  aresmar: 'Make a friendly **Tier 4 or lower** minion **Golden**.',
  laststand: 'Give a friendly minion **Rise** for the next combat.',
  executionersedge: 'Give a friendly minion **Critical Strike (50%)** for the next combat.',
  fieldmaneuvers: '**Choose One:** give a friendly minion **Ward** or **Flurry** for the next combat.',
  sp_flutter: 'Give a friendly minion **+10 Health**. If it is a **Dragon**, also give it **Flurry**.',
  'warding-ruby': 'Give a friendly minion **+1/+2**. If it is a **Kobold**, give it **Ward**.',
  'splintered-ruby': 'Give a friendly minion **+1/+1**. If it is a **Kobold**, it bounces once.',
  'dark-ruby': 'Give a friendly minion **+1/+1**. If it is a **Kobold**, it consumes the highest Health minion in the Shop as Rubies.',
};

describe('friendly-only targets say "friendly" (R-TEXT-TARGETFRIENDLY-01)', () => {
  it('the eight cards fixed on 2026-12-21 name a friendly minion', () => {
    for (const [id, text] of Object.entries(FIXED_20261221)) {
      const d = CARD_INDEX[id];
      expect(d?.target, id).toBe('friendly');
      expect(d?.text, id).toBe(text);
    }
  });

  it('no friendly-only card prints a bare "a minion"', () => {
    const offenders = friendlyOnly
      .filter((d) => bareMinion.test(d.text!) && !/friendly/i.test(d.text!))
      .map((d) => `${d.id}: ${d.text}`);
    expect(offenders).toEqual([]);
  });
});
