import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Balance',
  text: 'Balance: Growth is +1/+1, and four Dragons changed tier or stats.',
  details: [
    'Growth: gives +1/+1 (was +2/+2). Every card that casts Growth uses the new value.',
    'Sparkscale: 1/2 (was 2/3).',
    'Picky Dragon: Tier 4, 4/5 (was Tier 3, 3/4).',
    'Recaller: Tier 3, 3/3 (was Tier 4, 3/4).',
    'Keeper Crumb: Tier 4, 5/5 (was Tier 5, 5/6).',
  ],
});
