import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-31',
  category: 'Balance',
  launcher: { about: { type: 'hero', id: 'nexus' } },
  text: 'The Shard Weaver starts slower and grows more late in the game.',
  details: [
    'The Core starts at +1 Attack and +1 Health at End of Turn (was +2).',
    'Ember Shard: the Echo now gives its stats to all friendly and summoned minions, so minions summoned later in the fight get them too.',
    'Pulse Shard: +5, +7 and +9 at Shop Tiers 4, 5 and 6 (was +4, +5 and +6).',
    'Stone Shard: +10/+10, +15/+15 and +20/+20 at Shop Tiers 4, 5 and 6 (was +8/+8, +10/+10 and +14/+14).',
    'Giant Shard: +20/+20, +30/+30 and +40/+40 at Shop Tiers 4, 5 and 6 (was +15/+15, +20/+20 and +25/+25).',
    'Surge Shard: +4/+4 for each Shard bought this game (was +2/+2).',
  ],
});
