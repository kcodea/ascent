import { describe, expect, it } from 'vitest';
import { questBuffImproveText } from './cardText';

// Gilligan (owner 2026-12-15): the card prints the grant its NEXT payout gives.
describe('Gilligan live text', () => {
  it('keeps the printed text until it has improved', () => {
    expect(questBuffImproveText('n2_gilligan', false, 0)).toBeNull();
    expect(questBuffImproveText('n2_gilligan', false, undefined)).toBeNull();
  });
  it('prints +10/+10 after one payout and +15/+15 after two', () => {
    expect(questBuffImproveText('n2_gilligan', false, 1)).toContain('**{{+10/+10}}**');
    expect(questBuffImproveText('n2_gilligan', false, 2)).toContain('**{{+15/+15}}**');
  });
  it('Gilded doubles the current grant', () => {
    expect(questBuffImproveText('n2_gilligan', true, 1)).toContain('**{{+20/+20}}**');
  });
  it('leaves other cards alone', () => {
    expect(questBuffImproveText('n2_whitebeltwalter', false, 3)).toBeNull();
  });
});
