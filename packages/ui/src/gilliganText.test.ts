import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { questBuffImproveText } from './cardText';

// Gilligan (owner 2026-12-15, second change that day): the Reward is a Tune-Up, so there is no improving grant to
// print any more. The helper stays for any future `boardBuffImprove` Quest and leaves Gilligan alone.
describe('Gilligan text', () => {
  it('prints the Tune-Up Reward, plain and Gilded', () => {
    expect(CARD_INDEX['n2_gilligan']!.text).toBe('**Quest:** activate an **Equipment**. **Reward:** get a **Tune-Up**.');
    expect(CARD_INDEX['n2_gilligan']!.goldenText).toBe('**Quest:** activate an **Equipment**. **Reward:** get **2 Tune-Ups**.');
  });
  it('has no live grant to fold in', () => {
    for (const steps of [0, 1, 2, undefined]) expect(questBuffImproveText('n2_gilligan', false, steps)).toBeNull();
    expect(questBuffImproveText('n2_whitebeltwalter', false, 3)).toBeNull();
  });
});
